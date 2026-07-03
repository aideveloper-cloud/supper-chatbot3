# Logic การคำนวณจำนวนม้วนรั้วตาข่าย (Field Fence Roll Calculation)

เอกสารนี้กำหนด Logic สำหรับให้ AI หรือโปรแกรมคำนวณจำนวนม้วนรั้วตาข่ายที่ต้องใช้ จากความยาวพื้นที่ทั้งหมด

---

## 1\. Input

| ตัวแปร | ความหมาย | หน่วย |
| :---- | :---- | :---- |
| `total_length` | ความยาวพื้นที่ทั้งหมด | เมตร |
| `ROLL_LARGE` | ความยาวรั้วตาข่ายม้วนใหญ่ \= **50** | เมตร |
| `ROLL_SMALL` | ความยาวรั้วตาข่ายม้วนเล็ก \= **30** | เมตร |

---

## 2\. เงื่อนไข (Business Rules)

1. ใช้ม้วน **50 เมตร** ก่อนเสมอ  
2. คำนวณจำนวนม้วน 50 เมตร แบบ **เต็มม้วนเท่านั้น** (ปัดลง)  
3. นำความยาวที่เหลือมาคำนวณด้วยม้วน **30 เมตร**  
4. หากมีเศษ ให้ **ปัดขึ้น (Round Up)** เป็นจำนวนเต็มม้วน  
5. **ไม่สามารถใช้เศษม้วนได้** — ทุกม้วนต้องเป็นจำนวนเต็ม

---

## 3\. Pseudo Code

total\_length \= ความยาวพื้นที่ (เมตร)

\# ขั้นที่ 1: ม้วน 50 เมตร (ปัดลง)

roll50 \= floor(total\_length / 50\)

\# ขั้นที่ 2: ความยาวที่เหลือ

remaining \= total\_length \- (roll50 \* 50\)

\# ขั้นที่ 3: ม้วน 30 เมตร (ปัดขึ้นถ้ามีเศษ)

if remaining \> 0:

    roll30 \= ceil(remaining / 30\)

else:

    roll30 \= 0

\# ขั้นที่ 4: รวมจำนวนม้วนทั้งหมด

total\_rolls \= roll50 \+ roll30

---

## 4\. Output

| ตัวแปร | ความหมาย |
| :---- | :---- |
| `roll50` | จำนวนม้วน 50 เมตร |
| `roll30` | จำนวนม้วน 30 เมตร |
| `total_rolls` | จำนวนม้วนรวมทั้งหมด |

---

## 5\. ตัวอย่างการคำนวณ

### ตัวอย่างที่ 1 — พื้นที่ 200 เมตร

200 ÷ 50 \= 4 ม้วน

เหลือ 0 เมตร

ผลลัพธ์:

50 เมตร \= 4 ม้วน

30 เมตร \= 0 ม้วน

รวม      \= 4 ม้วน

### ตัวอย่างที่ 2 — พื้นที่ 230 เมตร

230 ÷ 50 \= 4 ม้วน

เหลือ 30 เมตร

30 ÷ 30 \= 1 ม้วน

ผลลัพธ์:

50 เมตร \= 4 ม้วน

30 เมตร \= 1 ม้วน

รวม      \= 5 ม้วน

### ตัวอย่างที่ 3 — พื้นที่ 240 เมตร

240 ÷ 50 \= 4 ม้วน

เหลือ 40 เมตร

40 ÷ 30 \= 1.33 → ปัดขึ้น \= 2 ม้วน

ผลลัพธ์:

50 เมตร \= 4 ม้วน

30 เมตร \= 2 ม้วน

รวม      \= 6 ม้วน

---

## 6\. ตัวอย่างโค้ด

### Python

import math

def calculate\_rolls(total\_length: float) \-\> dict:

    ROLL\_LARGE \= 50

    ROLL\_SMALL \= 30

    roll50 \= math.floor(total\_length / ROLL\_LARGE)

    remaining \= total\_length \- (roll50 \* ROLL\_LARGE)

    roll30 \= math.ceil(remaining / ROLL\_SMALL) if remaining \> 0 else 0

    return {

        "roll50": roll50,

        "roll30": roll30,

        "total\_rolls": roll50 \+ roll30,

    }

\# ตัวอย่าง

print(calculate\_rolls(240))

\# {'roll50': 4, 'roll30': 2, 'total\_rolls': 6}

### JavaScript

function calculateRolls(totalLength) {

  const ROLL\_LARGE \= 50;

  const ROLL\_SMALL \= 30;

  const roll50 \= Math.floor(totalLength / ROLL\_LARGE);

  const remaining \= totalLength \- (roll50 \* ROLL\_LARGE);

  const roll30 \= remaining \> 0 ? Math.ceil(remaining / ROLL\_SMALL) : 0;

  return {

    roll50,

    roll30,

    totalRolls: roll50 \+ roll30,

  };

}

// ตัวอย่าง

console.log(calculateRolls(240));

// { roll50: 4, roll30: 2, totalRolls: 6 }

---

## 7\. ตารางทดสอบ (Test Cases)

| total\_length | roll50 | remaining | roll30 | total\_rolls |
| :---- | :---- | :---- | :---- | :---- |
| 200 | 4 | 0 | 0 | 4 |
| 230 | 4 | 30 | 1 | 5 |
| 240 | 4 | 40 | 2 | 6 |
| 50 | 1 | 0 | 0 | 1 |
| 30 | 0 | 30 | 1 | 1 |
| 10 | 0 | 10 | 1 | 1 |
| 80 | 1 | 30 | 1 | 2 |
| 0 | 0 | 0 | 0 | 0 |

---

## 8\. หมายเหตุสำหรับ AI Agent

- หาก `total_length` น้อยกว่า 50 → `roll50 = 0` และคำนวณด้วยม้วน 30 เมตรทั้งหมด  
- หาก `total_length` เป็น 0 หรือค่าว่าง → คืนค่า `total_rolls = 0` และแจ้งผู้ใช้ว่าไม่มีพื้นที่ให้คำนวณ  
- หากค่า input ไม่ใช่ตัวเลข → ส่งกลับให้มนุษย์ตรวจสอบ (no-guessing policy)  
- ผลลัพธ์เป็นจำนวนเต็มม้วนเสมอ ไม่มีเศษม้วน

