export const clock = { t: 0 }
export const green = (t: number, ew: boolean) => ew ? t % 16 < 7 : t % 16 >= 8 && t % 16 < 15
