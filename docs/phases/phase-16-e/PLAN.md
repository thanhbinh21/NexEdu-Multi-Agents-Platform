# Phase 16-E — Learner experience

## Problem
Learner surface còn giải thích bằng internal state và đặt content/course trước mục tiêu.

## Goal và technical approach
Dùng lại PublicPageShell, shared cards, server actions và learning surfaces hiện có. Hiển thị mục tiêu, lý do liên quan, learning opportunity, source và action cụ thể. Không đưa policy/version/reason code lên UI learner; server vẫn giữ provenance cho audit.

## Exit gate
- Learner mở `/technology` và thấy nguồn, lý do liên quan và action học.
- Empty/error state nói bằng ngôn ngữ người dùng.
- Không local state giả lập mastery hoặc goal closure.
- Keyboard/focus behavior không bị phá vỡ.

## Residual
Full learn → practice → verify journey, responsive matrix và accessibility acceptance thuộc Phase 16 final.