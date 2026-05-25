# מערכת התקשרות אוטומטית — עדכון מבוטחים על ועדה רפואית

מערכת שורת פקודה (CLI) בפייתון שמתקשרת אוטומטית לרשימת מבוטחים ומשמיעה להם הודעה קולית בעברית עם פרטי הזימון לוועדה רפואית (תאריך, שעה, מיקום).

הנתונים נשארים מקומית במחשב שלך — לא נדרשת אפליקציית ווב ולא העלאה לגיליון מקוון.

## דרישות מקדימות

1. **Python 3.10+**
2. **חשבון Twilio** עם Account SID, Auth Token ומספר טלפון שולח (E.164, למשל `+9723XXXXXXX`). הרשמה: https://www.twilio.com (קרדיט trial של $15).
3. **קובץ contacts בפורמט CSV או XLSX** עם העמודות:
   - `name` — שם מלא
   - `phone` — מספר טלפון ישראלי (פורמטים נתמכים: `+972501234567`, `0501234567`, `00972501234567`)
   - `appointment_date` — לדוגמה `2026-06-15`
   - `appointment_time` — לדוגמה `10:30`
   - `location` — כתובת או שם המקום

יש תבנית מוכנה ב-`contacts_template.csv`.

## התקנה

```bash
python -m venv .venv
source .venv/bin/activate     # ב-Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# פתח את .env ומלא: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER, ORG_NAME
```

## שימוש

### בדיקת חיבור ל-Twilio (לא מתבצעת שיחה)

```bash
python -m src.cli test
```

### בדיקה יבשה — מדפיס מה היה אומר, בלי להתקשר

```bash
python -m src.cli send --file contacts.csv --dry-run
```

### שליחה מיידית

```bash
python -m src.cli send --file contacts.csv
```

### תזמון מראש

```bash
# מועד מוחלט
python -m src.cli schedule --file contacts.csv --at "2026-06-15 09:00"

# יחסית לעכשיו
python -m src.cli schedule --file contacts.csv --at "+10 minutes"
```

המתזמן רץ כתהליך חי — השאר את הטרמינל פתוח עד למועד הביצוע.

## עלויות (Twilio, מחירים מ-2026)

| פריט | עלות |
|------|------|
| מספר שולח ישראלי | ~$1 לחודש |
| שיחה לסלולר ישראלי (+972 5x) | ~$0.014 לדקה |
| שיחה לקווי ישראלי | ~$0.012 לדקה |
| TTS עברית (Polly Carmit) | כלול |

**דוגמה**: 50 שיחות של 30 שניות = ~$0.35 + עלות מספר. ה-trial של $15 מכסה ~1,000 דקות.

## אבטחה

- קבצי `.env` ו-`*.csv` ב-`.gitignore` (פרט לתבנית) — לא יועלו ל-git בטעות.
- בלוגים נחשפות רק 4 ספרות אחרונות של הטלפון (`***4567`), לא השם המלא.
- כל תקשורת עם Twilio מתבצעת מעל HTTPS.
- אין מעורבות של ענן/שרת חיצוני נוסף — הנתונים נשארים על המחשב שלך.
- מומלץ למחוק קבצי `contacts.csv` לאחר השלמת השיחות.

## בדיקות

```bash
pytest
```

## מבנה הפרויקט

```
src/
├── config.py       טעינת הגדרות מ-.env
├── contacts.py     קריאה ואימות CSV/XLSX
├── message.py      בניית TwiML עם הודעה קולית בעברית
├── caller.py       ביצוע שיחות דרך Twilio
├── scheduler.py    תזמון שיחות עתידיות
└── cli.py          שורת פקודה (send / schedule / test)
tests/              בדיקות pytest
```

## פתיחות לשיפור

- הוספת ספרה לאישור הגעה ("הקש 1 לאישור") — דורש webhook חוזר מ-Twilio.
- שדרוג TTS לאיכות גבוהה יותר עם Google Cloud TTS (`he-IL-Wavenet`).
- ניסיון חוזר אוטומטי במקרה של אין מענה/תפוס.
