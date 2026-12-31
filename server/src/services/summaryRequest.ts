function toWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

const SUMMARY_WORDS = new Set(
  toWords(`
    סיכום הסיכום תקציר התקציר סכם סכמי תסכם תסכמי תסכמו לסכם ותסכם ותסכמי וסכם
    summary summarize summarise summarized summarizing overview tldr
  `),
);

const TOPIC_WORDS = new Set(
  toWords(`
    על כתוב כתובים נכתב נאמר אומר מופיע יש תוכן התוכן תוכנו עוסק מדבר מדובר ספר ספרי תספר תספרי
    נושא הנושא נושאים הנושאים נקודות הנקודות עיקר העיקר
    about say says contain contains content contents written in inside topic topics points point
  `),
);

const DOCUMENT_WORDS = new Set(
  toWords(`
    מסמך המסמך במסמך למסמך שבמסמך קובץ הקובץ בקובץ שבקובץ
    document file
  `),
);

const NEUTRAL_WORDS = new Set(
  toWords(`
    מה מהו מהי מהם מהן במה הוא היא הם הן את של לי לנו זה הזה כאן פה כל כולו
    תעשה תעשי עשה עשי תכין תכיני הכן הכיני תן תני תכתוב תכתבי תקרא תקראי קרא קראי לקרוא
    אפשר בבקשה אנא אני רוצה צריך צריכה אשמח לקבל תוכל תוכלי יכול יכולה לעשות להכין לתת
    קצר קצרה בקצרה מלא כללי עיקרי עיקריים העיקריים עיקריות העיקריות מרכזי המרכזי מרכזיים המרכזיים מרכזיות המרכזיות
    what whats is are does do the a an this that of for me us my it
    please can could would you i want need like to give make create write tell show read and
    short brief quick whole entire full main key
  `),
);

export function isSummaryRequest(question: string): boolean {
  const words = toWords(
    question.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ""),
  );
  const hasWordFrom = (set: Set<string>) => words.some((word) => set.has(word));

  const isGeneral = words.every((word) =>
    [SUMMARY_WORDS, TOPIC_WORDS, DOCUMENT_WORDS, NEUTRAL_WORDS].some((set) =>
      set.has(word),
    ),
  );

  return (
    isGeneral &&
    (hasWordFrom(SUMMARY_WORDS) ||
      (hasWordFrom(TOPIC_WORDS) && hasWordFrom(DOCUMENT_WORDS)))
  );
}
