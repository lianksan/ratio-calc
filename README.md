# Proportion

A small calculator for proportions: `A / B = C / D`. Enter any three numbers and it finds the fourth.

**[Open the calculator →](https://lianksan.github.io/ratio-calc/)**

| Empty | Filled in |
|---|---|
| ![Empty proportion](docs/preview-empty.png) | ![Proportion 4 / 13 = 9 / D, solved as D = 29.25 with whole-number suggestions](docs/preview-filled.png) |

## Features

- **Solves for any cell.** Leave A, B, C or D empty; the formula and the result appear below as you type.
- **Checks a full proportion.** Fill in all four numbers and the equals sign is crossed out if the two sides don't match.
- **Suggests whole numbers.** When the result is a fraction, it offers up to three small changes that make it whole, such as `30 if A = 3.9`. Click one to apply it.
- **Fits long numbers.** Fractions widen, then the text shrinks, to make room.
- **Remembers your numbers.** They are kept in the browser and in the page address, so you can share a link: [`?a=4&b=13&c=9`](https://lianksan.github.io/ratio-calc/?a=4&b=13&c=9).
- **Works on phones**, with a numeric keyboard.

## Keyboard

| Key | Action |
|---|---|
| `R` `F` `U` `J` | Jump to A, B, C, D |
| `A` `B` `C` `D` | Same, by name |
| Arrow keys | Move between cells |
| `Tab` / `Shift+Tab` | Next / previous cell |

## Run locally

Plain HTML, CSS and JavaScript, with no build step or dependencies.

```bash
git clone https://github.com/lianksan/ratio-calc.git
cd ratio-calc
python3 -m http.server 8000
```

Then open http://localhost:8000.
