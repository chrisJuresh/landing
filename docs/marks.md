# The marks in the photographs

The [README](../README.md) explains what the marks are for. This is the detail.

- **Pixel Seal** is Meta's open watermark. Its 256 bits are the SHA-256 of
  `Photograph © Chris Juresh, chrisj.uk. All rights reserved.`, so anybody can check.
- **The site pattern** is lighter and darker specks which only the key can predict, the same in every copy.
- **The load pattern** is the same idea, with signs that encode the second the page was loaded. No visitor is recorded:
  it says when a copy was made, not who made it.

## Checking a picture

```
private/venv/Scripts/python.exe pipeline/check.py found.jpg
```

It works on a screenshot, a crop or an edit. Pixel Seal needs nothing but the public model. The two patterns need the
key and the original, so they can only be read on the owner's computer.

## What they survive

`pipeline/attack.py` does its worst to a copy and prints what is left. These are the ordinary things, done to two photographs delivered at 1500 pixels, the
second of them half pure black or white, where there is nothing to hide a mark in. Each cell gives the first and then
the second.

| | Pixel Seal, of 256 bits | site pattern, sd | load pattern, sd | load time read |
|---|---|---|---|---|
| as delivered | 251, 256 | 127, 53 | 150, 64 | yes, yes |
| screenshot | 248, 252 | 67, 36 | 78, 44 | yes, yes |
| 1080px, filter, q72 | 245, 221 | 39, 20 | 45, 26 | yes, yes |
| half cropped away | 242, 251 | 55, 49 | 64, 60 | yes, yes |
| a fifth left, q80 | 164, 209 | 24, 31 | 30, 40 | yes, yes |
| turned 3 degrees | 245, 250 | 74, 43 | 86, 54 | yes, yes |
| mirrored | 252, 256 | 109, 43 | 129, 52 | yes, yes |
| q30 | 239, 235 | 37, 16 | 44, 21 | yes, yes |
| 640px, q60 | 244, 225 | 14, 7 | 15, 10 | yes, yes |
| blurred | 252, 255 | 59, 34 | 67, 40 | yes, yes |
| noise | 241, 248 | 94, 21 | 113, 25 | yes, yes |
| denoised | 244, 254 | 35, 31 | 40, 36 | yes, yes |
| black and white | 251, 255 | 103, 39 | 119, 48 | yes, yes |

`sd` is standard deviations from chance. An unmarked picture gives about 128 bits and a site pattern of about 0, where 6
or more does not happen by chance. The load pattern is the best of every second since December 2026, so chance alone
comes to about 5, and a time counts as read only when it stands out from that.

Everything people ordinarily do to a picture leaves all three. Somebody who sets out to remove them gets further, and
the script tries that too. Pixel Seal goes first, because it is public. The two secret patterns outlast it on an
ordinary photograph, but not against everything, and not every method has been tried. What is left then is the original,
at full size and with its commitment dated by this repository.
