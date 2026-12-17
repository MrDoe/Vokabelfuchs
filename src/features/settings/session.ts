export const TEACHER_UNLOCK_KEY = 'vokabelfuchs-teacher'

export function isTeacherUnlocked(): boolean {
  return sessionStorage.getItem(TEACHER_UNLOCK_KEY) === '1'
}

export function unlockTeacher(): void {
  sessionStorage.setItem(TEACHER_UNLOCK_KEY, '1')
}

export function lockTeacher(): void {
  sessionStorage.removeItem(TEACHER_UNLOCK_KEY)
}
