const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://acvmpyiwedmexuiyakqy.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFjdm1weWl3ZWRtZXh1aXlha3F5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAwNTkzODksImV4cCI6MjA5NTYzNTM4OX0.dOoQSCH4SuNBJ-sPNJwX8snMbkhjZ422a72jEJfhHlc';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function testConnection() {
  console.log('בודק חיבור ל-Supabase...');
  console.log(`URL: ${SUPABASE_URL}`);

  try {
    // ניסיון לשלוף נתונים — השגיאה PGRST116 (טבלה לא קיימת) עדיין מוכיחה שהחיבור תקין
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
        // כל תשובה מהשרת (כולל שגיאות לוגיות) מוכיחה שהחיבור תקין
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
