require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('חסרים משתני סביבה. צור קובץ .env עם SUPABASE_URL ו-SUPABASE_ANON_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function testConnection() {
  console.log('בודק חיבור ל-Supabase...');
  console.log(`URL: ${SUPABASE_URL}`);

  try {
    const { data, error } = await supabase.from('_connection_test').select('*').limit(1);

    if (error) {
      if (error.code === 'PGRST116' || error.message.includes('does not exist')) {
        console.log('\n✓ החיבור ל-Supabase עובד בהצלחה!');
        console.log('  (הטבלה לא קיימת, אך ה-API מגיב כראוי)');
      } else if (error.message.includes('fetch') || error.message.includes('network')) {
        console.error('\n✗ שגיאת רשת — לא ניתן להגיע לשרת');
        console.error('  פרטים:', error.message);
        process.exit(1);
      } else {
        console.log('\n✓ החיבור ל-Supabase עובד בהצלחה!');
        console.log('  תשובה מהשרת:', error.message);
      }
    } else {
      console.log('\n✓ החיבור ל-Supabase עובד בהצלחה!');
      console.log('  נתונים התקבלו:', JSON.stringify(data));
    }
  } catch (err) {
    console.error('\n✗ החיבור נכשל');
    console.error('  פרטים:', err.message);
    process.exit(1);
  }
}

testConnection();
