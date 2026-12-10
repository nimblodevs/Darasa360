import { useCallback, useEffect, useState } from 'react';

export type TeacherLocale = 'en' | 'sw';

const STORAGE_KEY = 'darasa360.teacher_locale';
const LOCALE_EVENT = 'darasa360:teacher_locale_change';

const MESSAGES = {
  en: {
    'portal.eyebrow': 'Teacher Workspace',
    'portal.title': 'Teaching, Classes & Assessment',
    'portal.subtitle':
      'Manage your assigned classes, daily and lesson attendance, gradebook mark sheets, coursework assignments, term remarks, planning, and personal leave.',
    'nav.today': 'Today',
    'nav.classes': 'My Classes',
    'nav.attendance': 'Attendance',
    'nav.gradebook': 'Grading & Marks',
    'nav.assignments': 'Assignments',
    'nav.remarks': 'Remarks',
    'nav.planning': 'Planning',
    'nav.timetable': 'Timetable',
    'nav.notices': 'Notices & Pastoral',
    'nav.reports': 'Reports',
    'nav.me': 'Profile & Leave',
    'today.nextLesson': 'Next / Current Lesson',
    'today.takeRegister': 'Take Register',
    'today.viewClass': 'Open Class',
    'today.tasks': 'Due Tasks & Approvals',
    'today.alerts': 'Early-Warning Attendance Alerts',
    'today.duties': 'Assigned Duties Today',
    'today.cover': 'Assigned Cover Lessons',
    'today.notices': 'Recent Campus Notices',
    'today.retry': 'Retry Widget',
    'attendance.daily': 'Daily Roll Call',
    'attendance.lesson': 'Lesson Register',
    'attendance.markAllPresent': 'Mark All Present',
    'attendance.saveRegister': 'Save Register',
    'attendance.submitSession': 'Submit Register',
    'attendance.requestCorrection': 'Request Correction',
    'gradebook.saveMarks': 'Save Marks',
    'gradebook.submitMarks': 'Submit Marks',
    'gradebook.lockMarks': 'Lock Marks',
    'gradebook.cloneAssessment': 'Clone',
    'gradebook.importMarks': 'Import Excel / CSV',
    'gradebook.downloadTemplate': 'Download Template',
    'gradebook.requestChange': 'Request Mark Change',
    'gradebook.tabGrid': 'Mark Sheet',
    'gradebook.tabAnalysis': 'Class Analysis',
    'gradebook.tabHistory': 'Score History',
    'gradebook.tabRequests': 'Change Requests',
    'status.PRESENT': 'Present',
    'status.ABSENT': 'Absent',
    'status.LATE': 'Late',
    'status.EXCUSED': 'Excused',
    'status.SUSPENDED': 'Suspended',
    'common.loading': 'Loading...',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.submit': 'Submit',
    'common.approve': 'Approve',
    'common.reject': 'Reject',
  },
  sw: {
    'portal.eyebrow': 'Kituo cha Mwalimu',
    'portal.title': 'Ufundishaji, Madarasa na Tathmini',
    'portal.subtitle':
      'Simamia madarasa yako, mahudhurio ya siku na kipindi, daftari la alama, kazi za wanafunzi, maoni ya ripoti, mipango ya masomo na likizo.',
    'nav.today': 'Leo',
    'nav.classes': 'Madarasa Yangu',
    'nav.attendance': 'Mahudhurio',
    'nav.gradebook': 'Alama na Tathmini',
    'nav.assignments': 'Kazi za Darasa',
    'nav.remarks': 'Maoni ya Ripoti',
    'nav.planning': 'Mipango ya Masomo',
    'nav.timetable': 'Ratiba',
    'nav.notices': 'Matangazo na Malezi',
    'nav.reports': 'Ripoti',
    'nav.me': 'Wasifu na Likizo',
    'today.nextLesson': 'Kipindi Kijacho / Cha Sasa',
    'today.takeRegister': 'Chukua Mahudhurio',
    'today.viewClass': 'Fungua Darasa',
    'today.tasks': 'Majukumu na Idhini',
    'today.alerts': 'Tahadhari za Utoro',
    'today.duties': 'Majukumu ya Zamu Leo',
    'today.cover': 'Vipindi vya Mbadala Leo',
    'today.notices': 'Matangazo ya Karibuni',
    'today.retry': 'Jaribu Tena',
    'attendance.daily': 'Mahudhurio ya Siku',
    'attendance.lesson': 'Mahudhurio ya Kipindi',
    'attendance.markAllPresent': 'Weka Wote Wapo',
    'attendance.saveRegister': 'Hifadhi Daftari',
    'attendance.submitSession': 'Wasilisha Daftari',
    'attendance.requestCorrection': 'Omba Marekebisho',
    'gradebook.saveMarks': 'Hifadhi Alama',
    'gradebook.submitMarks': 'Wasilisha Alama',
    'gradebook.lockMarks': 'Funga Alama',
    'gradebook.cloneAssessment': 'Nakili',
    'gradebook.importMarks': 'Pakia Excel / CSV',
    'gradebook.downloadTemplate': 'Pakua Kiolezo',
    'gradebook.requestChange': 'Omba Badiliko la Alama',
    'gradebook.tabGrid': 'Jedwali la Alama',
    'gradebook.tabAnalysis': 'Uchambuzi wa Darasa',
    'gradebook.tabHistory': 'Historia ya Alama',
    'gradebook.tabRequests': 'Maombi ya Marekebisho',
    'status.PRESENT': 'Yupo',
    'status.ABSENT': 'Hayupo',
    'status.LATE': 'Amechelewa',
    'status.EXCUSED': 'Ana Ruhusa',
    'status.SUSPENDED': 'Amesimamishwa',
    'common.loading': 'Inapakia...',
    'common.save': 'Hifadhi',
    'common.cancel': 'Ghairi',
    'common.submit': 'Wasilisha',
    'common.approve': 'Idhinisha',
    'common.reject': 'Kataa',
  },
} as const;

export type TeacherI18nKey = keyof typeof MESSAGES.en;

export function getStoredTeacherLocale(): TeacherLocale {
  try {
    if (typeof window === 'undefined') return 'en';
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === 'sw' ? 'sw' : 'en';
  } catch {
    return 'en';
  }
}

export function setStoredTeacherLocale(locale: TeacherLocale): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, locale);
      window.dispatchEvent(new CustomEvent(LOCALE_EVENT, { detail: locale }));
    }
  } catch {
    // ignore storage failures
  }
}

export function translateTeacher(locale: TeacherLocale, key: TeacherI18nKey): string {
  return MESSAGES[locale][key] ?? MESSAGES.en[key] ?? key;
}

export function formatTeacherDate(
  locale: TeacherLocale,
  value: string | Date,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(locale === 'sw' ? 'sw-KE' : 'en-KE', {
    dateStyle: 'medium',
    ...options,
  }).format(date);
}

export function formatTeacherNumber(
  locale: TeacherLocale,
  value: number,
  options?: Intl.NumberFormatOptions
): string {
  return new Intl.NumberFormat(locale === 'sw' ? 'sw-KE' : 'en-KE', options).format(value);
}

export function useTeacherI18n() {
  const [locale, setLocaleState] = useState<TeacherLocale>(getStoredTeacherLocale);

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<TeacherLocale>;
      if (custom.detail === 'en' || custom.detail === 'sw') {
        setLocaleState(custom.detail);
      } else {
        setLocaleState(getStoredTeacherLocale());
      }
    };
    window.addEventListener(LOCALE_EVENT, handler);
    return () => window.removeEventListener(LOCALE_EVENT, handler);
  }, []);

  const setLocale = useCallback((next: TeacherLocale) => {
    setLocaleState(next);
    setStoredTeacherLocale(next);
  }, []);

  const t = useCallback(
    (key: TeacherI18nKey) => translateTeacher(locale, key),
    [locale]
  );

  return {
    locale,
    setLocale,
    t,
    formatDate: (value: string | Date, options?: Intl.DateTimeFormatOptions) =>
      formatTeacherDate(locale, value, options),
    formatNumber: (value: number, options?: Intl.NumberFormatOptions) =>
      formatTeacherNumber(locale, value, options),
  };
}
