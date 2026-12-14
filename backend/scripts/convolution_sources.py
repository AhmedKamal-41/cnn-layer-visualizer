"""Identify which convolution outputs supply each convolution's input."""

from torch import nn
from torch.fx import symbolic_trace


def trace_convolution_sources(model: nn.Module) -> dict[str, list[int]]:
    """Return the nearest convolution producers, carrying -1 for the model input."""
    graph = symbolic_trace(model.eval())
    frontiers = {}
    sources = {}
    for node in graph.graph.nodes:
        if node.op == "placeholder":
            frontiers[node] = {-1}
            continue

        incoming = set()
        for parent in node.all_input_nodes:
            incoming.update(frontiers[parent])

        if node.op == "call_module" and isinstance(graph.get_submodule(node.target), nn.Conv2d):
            if node.target in sources:
                raise ValueError(f"Convolution {node.target} executed more than once")
            frontiers[node] = {len(sources)}
            sources[node.target] = sorted(incoming)
        else:
            # Residual adds and concatenations carry every contributing branch.
            frontiers[node] = incoming
    return sources
