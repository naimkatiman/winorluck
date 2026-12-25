# Resolution matrix

Target http://127.0.0.1:8787/. Matrix custom. 2026-12-25T16:37:53.131Z.
Totals. broken 4, weak 3, info 0. Looked at 1370 elements over 2 states in 2 viewports.

| Viewport | State | Broken | Weak | Info | Screenshot |
|---|---|---|---|---|---|
| custom-390x844-3x | initial | 2 | 3 | 0 | custom-390x844-3x__initial.png |
| custom-1440x900-1x | initial | 2 | 0 | 0 | custom-1440x900-1x__initial.png |

## Broken (4)

- custom-390x844-3x / initial / canvas / `#world`. blurry, the backing store is 300px for 1170 device pixels
- custom-390x844-3x / initial / canvas / `#world`. stretched, backing aspect 2.00 but shown at 0.46
- custom-1440x900-1x / initial / canvas / `#world`. blurry, the backing store is 300px for 1440 device pixels
- custom-1440x900-1x / initial / canvas / `#world`. stretched, backing aspect 2.00 but shown at 1.60

## Weak (3)

- custom-390x844-3x / initial / tinyTap / `html > body > a.skip` "Skip to the result". 1x1px touch target, the guideline is 44px
- custom-390x844-3x / initial / tinyTap / `#try > header > a.brand` "WinOrLuck". 118x25px touch target, the guideline is 44px
- custom-390x844-3x / initial / overlap / `#best > div.a-side > p.a-more > a` "luck test". overlaps #best > div.a-side > p.a-more > a by 100%

## Info (0)

None.

## By check

- broken canvas 4
- weak overlap 1
- weak tinyTap 2

## How to reach these states

Waited 6000 ms on the first screen of each size.

