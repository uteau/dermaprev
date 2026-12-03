"""Single source of truth for preprocessing.

Both training and the backend's inference path MUST use this module so that the
input distribution the model sees at training time matches what it sees in
production. The training transform adds augmentation on top of the shared
`inference_transform`; nothing else differs.

Why RandomResizedCrop for training but Resize+CenterCrop for inference?
HAM10000 images are 600x450 (4:3). The app receives arbitrary phone photos.
Training with RRC teaches the model to be scale/position invariant; inference
applies the deterministic center crop analogue.
"""

from __future__ import annotations

import torchvision.transforms as T

# ImageNet statistics: we fine-tune ImageNet-pretrained weights.
MEAN = (0.485, 0.456, 0.406)
STD = (0.229, 0.224, 0.225)
SIZE = 224


def inference_transform(size: int = SIZE) -> T.Compose:
    """Deterministic transform used in the app. Also the evaluation transform."""
    return T.Compose(
        [
            T.Resize((size, size), antialias=True, interpolation=T.InterpolationMode.BICUBIC),
            T.ToTensor(),
            T.Normalize(MEAN, STD),
        ]
    )


def train_transform(size: int = SIZE) -> T.Compose:
    """Augmentation tuned for phone photos: colour, brightness, blur, rotation, crops."""
    return T.Compose(
        [
            T.RandomResizedCrop(size, scale=(0.65, 1.0), ratio=(0.8, 1.25), antialias=True),
            T.RandomHorizontalFlip(p=0.5),
            T.RandomVerticalFlip(p=0.2),
            T.RandomApply([T.RandomRotation(degrees=20)], p=0.6),
            T.ColorJitter(brightness=0.25, contrast=0.25, saturation=0.25, hue=0.03),
            T.RandomApply([T.GaussianBlur(kernel_size=5, sigma=(0.1, 1.5))], p=0.25),
            T.RandomAdjustSharpness(sharpness_factor=2.0, p=0.15),
            T.ToTensor(),
            T.Normalize(MEAN, STD),
        ]
    )
