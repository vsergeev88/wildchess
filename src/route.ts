const listeners = new Set<() => void>()

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function go(to: string) {
  history.pushState({}, '', to)
  listeners.forEach((listener) => listener())
}

const seats = new Map<string, string>()

export function seatKey(code: string): string {
  return `wildchess-seat:${code}`
}

export function loadSeat(code: string): string | null {
  return seats.get(code) ?? localStorage.getItem(seatKey(code))
}

export function saveSeat(code: string, secret: string) {
  seats.set(code, secret)
  localStorage.setItem(seatKey(code), secret)
}

export function dropSeat(code: string) {
  seats.delete(code)
  localStorage.removeItem(seatKey(code))
}
