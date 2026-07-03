# CALC SPEC — Fence Panel BOM (รั้วตะแกรงเหล็ก)

## ALGORITHM (เรียงลำดับการคำนวณ)

STEP 1  ใช้ความยาวแผงมาตรฐาน `panel_length_m`

STEP 2  panels \= ROUNDDOWN(length\_m / panel\_length\_m)      \# ใช้จำนวนช่วงเต็มของแผง

          ถ้าคำนวณได้น้อยกว่า 1 ให้ใช้ 1 แผง

STEP 3  posts  \= panels \+ 1                        \# เสามากกว่าแผง 1 ต้น

STEP 4  if install\_surface \== "soil":

            anchors \= 0

        else:

            anchors \= posts \* 4                   \# quote มาตรฐานใส่พุก 3 หุน

## FORMULAS (copy-ready)

| Output | Formula |
| :---- | :---- |
| panels | `MAX(1, FLOOR(length_m / panel_length_m))` |
| posts | `panels + 1` |
| anchors | `install_surface == "soil" ? 0 : posts * 4` |

Excel equivalents:

panels   \= MAX(1, ROUNDDOWN(length / panel\_length, 0\))

posts    \= panels \+ 1

anchors  \= IF(surface="soil", 0, posts\*4\)

## PSEUDOCODE

def fence\_bom(length\_m, panel\_length\_m=2.4, install\_surface="concrete", overlap\_m=None):

    import math

    panels  \= max(1, math.floor(length\_m / panel\_length\_m))

    posts   \= panels \+ 1

    anchors \= 0 if install\_surface \== "soil" else posts \* 4

    return {"panels": panels, "posts": posts, "anchors": anchors}

## PARAMETER TABLE (panel length)

| panel\_length\_m | panels\_per\_100m |
| :---- | :---- |
| 2.0 | 50 |
| 2.4 | 41 |
| 3.0 | 33 |

## TEST CASES (verify your implementation)

| length\_m | panel\_length\_m | surface | → panels | posts | anchors |
| :---- | :---- | :---- | :---- | :---- | :---- |
| 10 | 2.4 | concrete | 4 | 5 | 20 |
| 100 | 2.4 | concrete | 41 | 42 | 168 |
| 60 | 2.4 | concrete | 25 | 26 | 104 |
| 100 | 2.0 | concrete | 50 | 51 | 204 |
| 100 | 3.0 | concrete | 33 | 34 | 136 |
| 60 | 2.4 | soil | 25 | 26 | 0 |

All values above are confirmed against the source quotations.

## EDGE CASES & RULES

- **Rounding:** ใช้จำนวนแผงจากช่วงเต็มของแผง (`FLOOR(length / panel_length)`) และขั้นต่ำ 1 แผง
- **Soil install:** anchors \= 0; หากไม่ระบุพื้น ให้ quote มาตรฐานใส่พุก 3 หุน = posts × 4
- **Posts always \= panels \+ 1** (เสาหัว-ท้าย).  
- **Unknown panel length:** use the provided `panel_length_m` directly in `FLOOR(length / panel_length_m)`.  
- **Gabion exception (different product):** posts \= ROUNDUP(length/2.06)+1, panels \= (posts−1)×2. Use only if explicitly รั้วหิน/Gabion.

## WORKED EXAMPLE

Input: length\_m=10, panel\_length\_m=2.4, surface=concrete

panels  \= ROUNDDOWN(10 / 2.4) \= 4

posts   \= 4 \+ 1 \= 5

anchors \= 5 \* 4 \= 20

Output: { panels: 4, posts: 5, anchors: 20 }  
