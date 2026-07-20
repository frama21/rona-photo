"""Metrics and losses for denoise / super-resolution / segmentation tasks.

Losses (charbonnier, l1, bce_dice, ssim_l1) live here so downstream agents can
import everything from ``lumen_ai_engine.utils.metrics``.
"""

from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F


# --------------------------------------------------------------------------- #
# Image quality metrics
# --------------------------------------------------------------------------- #
def psnr(pred: torch.Tensor, target: torch.Tensor, max_val: float = 1.0) -> float:
    """Peak signal-to-noise ratio (dB) on clamped [0, 1] tensors.

    Returns a finite float; identical inputs yield a large but finite value.
    """
    pred = pred.detach().float().clamp(0.0, 1.0)
    target = target.detach().float().clamp(0.0, 1.0)
    mse = F.mse_loss(pred, target).item()
    if mse <= 1e-12:
        return 100.0
    return float(10.0 * torch.log10(torch.tensor(max_val ** 2 / mse)).item())


def _gaussian_window(window_size: int, sigma: float, channels: int, device, dtype) -> torch.Tensor:
    coords = torch.arange(window_size, device=device, dtype=dtype) - window_size // 2
    g = torch.exp(-(coords ** 2) / (2 * sigma ** 2))
    g = (g / g.sum()).unsqueeze(1)
    kernel_2d = g @ g.t()
    return kernel_2d.expand(channels, 1, window_size, window_size).contiguous()


def ssim(
    pred: torch.Tensor,
    target: torch.Tensor,
    window_size: int = 11,
    sigma: float = 1.5,
    max_val: float = 1.0,
) -> torch.Tensor:
    """Windowed structural similarity index; returns a scalar tensor mean SSIM.

    Accepts CHW or NCHW; differentiable so it can be used inside a loss.
    """
    if pred.ndim == 3:
        pred = pred.unsqueeze(0)
        target = target.unsqueeze(0)
    pred = pred.float()
    target = target.float()
    channels = pred.shape[1]
    window = _gaussian_window(window_size, sigma, channels, pred.device, pred.dtype)
    pad = window_size // 2

    mu1 = F.conv2d(pred, window, padding=pad, groups=channels)
    mu2 = F.conv2d(target, window, padding=pad, groups=channels)
    mu1_sq, mu2_sq, mu1_mu2 = mu1 ** 2, mu2 ** 2, mu1 * mu2

    sigma1_sq = F.conv2d(pred * pred, window, padding=pad, groups=channels) - mu1_sq
    sigma2_sq = F.conv2d(target * target, window, padding=pad, groups=channels) - mu2_sq
    sigma12 = F.conv2d(pred * target, window, padding=pad, groups=channels) - mu1_mu2

    c1 = (0.01 * max_val) ** 2
    c2 = (0.03 * max_val) ** 2
    ssim_map = ((2 * mu1_mu2 + c1) * (2 * sigma12 + c2)) / (
        (mu1_sq + mu2_sq + c1) * (sigma1_sq + sigma2_sq + c2)
    )
    return ssim_map.mean()


# --------------------------------------------------------------------------- #
# Segmentation metrics
# --------------------------------------------------------------------------- #
def iou(pred: torch.Tensor, target: torch.Tensor, thr: float = 0.5, eps: float = 1e-6) -> float:
    """Intersection-over-union for binary masks (pred assumed in [0, 1])."""
    p = (pred.detach().float() >= thr).float()
    t = (target.detach().float() >= thr).float()
    inter = (p * t).sum()
    union = p.sum() + t.sum() - inter
    return float(((inter + eps) / (union + eps)).item())


def dice_coefficient(pred: torch.Tensor, target: torch.Tensor, eps: float = 1e-6) -> torch.Tensor:
    """Soft Dice coefficient (differentiable); returns a scalar tensor."""
    p = pred.float().reshape(pred.shape[0], -1) if pred.ndim > 1 else pred.float().reshape(1, -1)
    t = target.float().reshape(target.shape[0], -1) if target.ndim > 1 else target.float().reshape(1, -1)
    inter = (p * t).sum(dim=1)
    denom = p.sum(dim=1) + t.sum(dim=1)
    dice = (2 * inter + eps) / (denom + eps)
    return dice.mean()


def pixel_accuracy(pred: torch.Tensor, target: torch.Tensor, thr: float = 0.5) -> float:
    """Fraction of correctly classified pixels for binary masks."""
    p = (pred.detach().float() >= thr).float()
    t = (target.detach().float() >= thr).float()
    return float((p == t).float().mean().item())


# --------------------------------------------------------------------------- #
# Losses
# --------------------------------------------------------------------------- #
def l1(pred: torch.Tensor, target: torch.Tensor) -> torch.Tensor:
    """Mean L1 loss."""
    return F.l1_loss(pred, target)


def charbonnier(pred: torch.Tensor, target: torch.Tensor, eps: float = 1e-3) -> torch.Tensor:
    """Charbonnier (smooth L1-like) loss."""
    return torch.sqrt((pred - target) ** 2 + eps ** 2).mean()


def bce_dice(pred: torch.Tensor, target: torch.Tensor) -> torch.Tensor:
    """0.5 * BCE + 0.5 * (1 - Dice) for sigmoid segmentation outputs in [0, 1]."""
    bce = F.binary_cross_entropy(pred.clamp(1e-6, 1.0 - 1e-6), target.float())
    dice_loss = 1.0 - dice_coefficient(pred, target)
    return 0.5 * bce + 0.5 * dice_loss


def ssim_l1(pred: torch.Tensor, target: torch.Tensor, alpha: float = 0.8) -> torch.Tensor:
    """Denoise loss: alpha * L1 + (1 - alpha) * (1 - SSIM)."""
    return alpha * l1(pred, target) + (1.0 - alpha) * (1.0 - ssim(pred, target))


# --------------------------------------------------------------------------- #
# Perceptual (optional)
# --------------------------------------------------------------------------- #
class VGG19PerceptualLoss(nn.Module):
    """Perceptual loss on VGG19 features (lazy torchvision load).

    If torchvision is unavailable, ``forward`` returns a zero tensor so training
    still runs. Expects inputs in [0, 1].
    """

    def __init__(self, layer: int = 16, resize: bool = True) -> None:
        super().__init__()
        self._layer = layer
        self._resize = resize
        self._features: nn.Module | None = None
        self._available = True
        register = self.register_buffer
        register("_mean", torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1))
        register("_std", torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1))

    def _ensure_loaded(self, device: torch.device) -> None:
        if self._features is not None or not self._available:
            return
        try:
            from torchvision.models import VGG19_Weights, vgg19

            vgg = vgg19(weights=VGG19_Weights.DEFAULT).features[: self._layer]
            for p in vgg.parameters():
                p.requires_grad_(False)
            self._features = vgg.eval().to(device)
        except Exception:  # torchvision missing or weights unavailable
            self._available = False

    def forward(self, pred: torch.Tensor, target: torch.Tensor) -> torch.Tensor:
        self._ensure_loaded(pred.device)
        if not self._available or self._features is None:
            return torch.zeros((), device=pred.device, dtype=pred.dtype)
        p = (pred - self._mean) / self._std
        t = (target - self._mean) / self._std
        return F.l1_loss(self._features(p), self._features(t))


def calculate_lpips(a: torch.Tensor, b: torch.Tensor) -> float:
    """LPIPS placeholder. Returns 0.0.

    Real LPIPS requires the ``lpips`` package; kept as a stub so the metric
    surface exists without a hard dependency.
    """
    return 0.0
