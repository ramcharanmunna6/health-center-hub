# Accessibility & Inclusive Design Specification

## Overview

Health Center Hub is committed to universal accessibility across diverse user capabilities, literacy levels, languages, and device environments.

---

## 1. Low-Literacy & High-Accessibility Mode

Designed for users who experience challenges navigating complex digital healthcare forms:

- **Simplified UI Layout**: Large touch buttons (minimum 48px height), prominent visual icons, and high-contrast color coding.
- **Multilingual Spoken Labels**: Audio hints and labels in English, Hindi, and Telugu.
- **Minimal Navigation Depth**: Direct 1-tap access to Appointments, Prescriptions, Health Records, Documents, and Emergency Info.
- **Security Parity**: Security controls and authorization guards remain 100% active in low-literacy mode.

---

## 2. Universal Design Features

1. **Keyboard Navigation**: Full tab index order, visible focus rings (`focus:ring-2 focus:ring-teal-500`), and accessible keyboard shortcuts.
2. **Screen Reader Compatibility**: ARIA labels on all interactive controls (`aria-label`, `aria-pressed`, `aria-expanded`).
3. **Text Contrast & Scaling**: High contrast text adhering to WCAG 2.1 AA standards; scalable text for custom browser font sizes.
4. **No Color-Only Indicators**: All status indicators include explicit text labels alongside color accents.
5. **Reduced Motion Support**: Respects `prefers-reduced-motion` CSS preferences for animations.
