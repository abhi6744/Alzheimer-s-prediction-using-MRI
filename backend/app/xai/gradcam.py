"""Grad-CAM++ for the four-backbone ensemble.

Why this implementation is different from a naive Grad-CAM script: the saved
model is one functional graph, and the four backbones are nested models whose
input tensors are not directly connected to the outer ``input_layer``.  We
rebuild each branch's feeder from ``_inbound_nodes[0].input_tensors[0]``.

The expensive part of Grad-CAM is *not* the forward pass; it is backpropagating
third-order derivatives through 50M backbone parameters.  Grad-CAM only needs
derivatives of the class score with respect to the final convolutional feature
maps, so we run the four backbones forward once, freeze the feature maps, and
take all derivatives through the small GAP + dense head.  This is exactly the
same quantity, ~10x faster, and keeps every gradient on the trained weights.

Gradients are taken of the model's sigmoid output.  The sigmoid is P(CN), so a
CN explanation differentiates P(CN) and an AD explanation differentiates
P(AD) = 1 - P(CN).  This keeps explanations aligned with the predictor.
"""

from __future__ import annotations

import threading

import numpy as np

from ..config import CLASSES, GRADCAM_TARGETS, SIGMOID_IS_PROBABILITY_OF


class GradCamError(RuntimeError):
    pass


class GradCamPlusPlus:
    def __init__(self, model_service) -> None:
        self.service = model_service
        self._graph = None
        self._lock = threading.Lock()

    # ------------------------------------------------------------------
    # Graph construction
    # ------------------------------------------------------------------
    def _build(self):
        import tensorflow as tf

        model = self.service.model
        branches = {}
        conv_outputs = []
        for name, spec in GRADCAM_TARGETS.items():
            backbone = model.get_layer(name)
            feeder = backbone._inbound_nodes[0].input_tensors[0]
            pre = tf.keras.Model(inputs=model.inputs[0], outputs=feeder, name=f"{name}_pre")
            conv_tensor = backbone.get_layer(spec["layer"]).output
            feat = tf.keras.Model(inputs=backbone.inputs[0], outputs=conv_tensor, name=f"{name}_feat")
            tail = tf.keras.Model(inputs=conv_tensor, outputs=backbone.outputs[0], name=f"{name}_tail")
            branches[name] = {"pre": pre, "feat": feat, "tail": tail}
            conv_outputs.append(feat(pre(model.inputs[0])))

        feature_model = tf.keras.Model(
            inputs=model.inputs[0],
            outputs=conv_outputs,
            name="gradcam_feature_model",
        )
        graph = {
            "branches": branches,
            "feature_model": feature_model,
            "dense_4": model.get_layer("dense_4"),
            "dropout_3": model.get_layer("dropout_3"),
            "dense_5": model.get_layer("dense_5"),
        }
        self._graph = graph
        return graph

    def _ensure_graph(self):
        if self._graph is None:
            with self._lock:
                if self._graph is None:
                    self._build()
        return self._graph

    # ------------------------------------------------------------------
    # Forward through the frozen feature maps
    # ------------------------------------------------------------------
    @staticmethod
    def _head_forward(conv_tensors, graph):
        import tensorflow as tf

        feats = []
        for name, conv in zip(graph["branches"].keys(), conv_tensors):
            feats.append(graph["branches"][name]["tail"](conv, training=False))
        head = tf.concat(feats, axis=-1)
        head = graph["dense_4"](head)
        head = graph["dropout_3"](head, training=False)
        return graph["dense_5"](head)[:, 0]

    # ------------------------------------------------------------------
    # Explanation
    # ------------------------------------------------------------------
    def explain(self, model_input: np.ndarray, target_class: str) -> dict:
        """Return ``{backbone: 224x224 heatmap, 'fused': ...}`` plus metadata."""
        import tensorflow as tf

        if target_class not in CLASSES:
            raise GradCamError(f"target_class must be one of {CLASSES}, got {target_class}")
        graph = self._ensure_graph()
        batch = tf.convert_to_tensor(np.asarray(model_input, dtype=np.float32)[None, ...])

        conv_tensors = graph["feature_model"](batch, training=False)
        if not isinstance(conv_tensors, (list, tuple)):
            conv_tensors = [conv_tensors]
        conv_tensors = [tf.convert_to_tensor(c) for c in conv_tensors]

        with tf.GradientTape(persistent=True) as tape3:
            with tf.GradientTape(persistent=True) as tape2:
                with tf.GradientTape(persistent=True) as tape1:
                    for conv in conv_tensors:
                        tape1.watch(conv)
                        tape2.watch(conv)
                        tape3.watch(conv)
                    p_cn = self._head_forward(conv_tensors, graph)
                    score = (
                        p_cn
                        if target_class == SIGMOID_IS_PROBABILITY_OF
                        else 1.0 - p_cn
                    )
                first = [tape1.gradient(score, conv) for conv in conv_tensors]
                for grad in first:
                    if grad is not None:
                        tape2.watch(grad)
                        tape3.watch(grad)
            second = [
                tape2.gradient(grad, conv) if grad is not None else None
                for grad, conv in zip(first, conv_tensors)
            ]
            for grad in second:
                if grad is not None:
                    tape3.watch(grad)
        third = [
            tape3.gradient(grad, conv) if grad is not None else None
            for grad, conv in zip(second, conv_tensors)
        ]
        del tape1, tape2, tape3

        from .common import resize_map

        heatmaps: dict[str, np.ndarray] = {}
        diagnostics: dict[str, dict] = {}
        for name, conv, g1, g2, g3 in zip(
            graph["branches"].keys(), conv_tensors, first, second, third
        ):
            if g1 is None:
                raise GradCamError(f"No gradient reached {name}; the branch is disconnected.")
            a = np.asarray(conv[0].numpy(), dtype=np.float32)
            g1n = np.asarray(g1[0].numpy(), dtype=np.float32)
            g2n = np.asarray(g2[0].numpy(), dtype=np.float32) if g2 is not None else None
            g3n = np.asarray(g3[0].numpy(), dtype=np.float32) if g3 is not None else None

            cam = None
            method = "gradcam++"
            if g2n is not None and g3n is not None:
                denom = 2.0 * g2n + np.sum(g3n * a, axis=(0, 1), keepdims=True) + 1e-7
                alpha = np.divide(g2n, denom, out=np.zeros_like(g2n), where=np.abs(denom) > 1e-12)
                alpha = np.nan_to_num(alpha, nan=0.0, posinf=0.0, neginf=0.0)
                weights = np.sum(alpha * np.maximum(g1n, 0.0), axis=(0, 1))
                cam = np.maximum(np.sum(weights[None, None, :] * a, axis=-1), 0.0)
                if not np.isfinite(cam).all() or float(cam.max()) <= 1e-9:
                    cam = None

            if cam is None:
                method = "gradcam"
                weights = np.mean(g1n, axis=(0, 1))
                cam = np.maximum(np.sum(weights[None, None, :] * a, axis=-1), 0.0)

            lo = float(cam.min())
            hi = float(cam.max())
            if hi - lo > 1e-9:
                cam = (cam - lo) / (hi - lo)
            else:
                cam = np.zeros_like(cam, dtype=np.float32)
            heatmaps[name] = resize_map(cam, (224, 224))
            diagnostics[name] = {
                "method": method,
                "feature_shape": [int(v) for v in a.shape],
                "grad_abs_max": float(np.max(np.abs(g1n))),
                "cam_max": float(np.max(cam)),
            }

        fused = np.mean(np.stack(list(heatmaps.values()), axis=0), axis=0)
        heatmaps["fused"] = fused.astype(np.float32)

        p_cn_value = float(p_cn[0].numpy())
        return {
            "heatmaps": heatmaps,
            "metadata": {
                "target_class": target_class,
                "explained_output": (
                    f"P({SIGMOID_IS_PROBABILITY_OF})"
                    if target_class == SIGMOID_IS_PROBABILITY_OF
                    else f"1 - P({SIGMOID_IS_PROBABILITY_OF})"
                ),
                "p_cn": p_cn_value,
                "p_ad": 1.0 - p_cn_value,
                "backbones": diagnostics,
                "fusion": "equal-weight mean of per-backbone normalised maps",
                "gradient_scope": "classification head (feature maps frozen)",
            },
        }
