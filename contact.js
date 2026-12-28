// Only emit plain international or national subscriber numbers. Never dial extensions or service codes.
const Contact = {
  number(raw) {
    if (typeof raw !== 'string' || raw.length > 40) return ''
    const value = raw
      .trim()
      .replace(/[၀-၉]/g, (c) => String(c.charCodeAt(0) - 0x1040))
      .replace(/[ ()-]/g, '')
    return /^\+?\d{7,15}$/.test(value) ? value : ''
  },
  point(p) {
    return p &&
      Number.isFinite(p.lat) &&
      Math.abs(p.lat) <= 90 &&
      Number.isFinite(p.lng) &&
      Math.abs(p.lng) <= 180
      ? { lat: p.lat, lng: p.lng }
      : null
  },
}
if (typeof module !== 'undefined') module.exports = Contact
