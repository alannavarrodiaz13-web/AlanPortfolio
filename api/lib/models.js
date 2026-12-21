export const models=["18 Pro Max","18 Pro","17 Pro Max","17 Pro","Air","17","17e",
 ...[16,15,14].flatMap(n=>[n+" Pro Max",n+" Pro",n+" Plus",String(n),...(n===16?["16e"]:[])]),
 ...[13,12].flatMap(n=>[n+" Pro Max",n+" Pro",String(n),n+" mini"]),
 "11 Pro Max","11 Pro","11","XS Max","XS","XR","X","SE (3rd generation)","SE (2nd generation)","SE (1st generation)",
 "8 Plus","8","7 Plus","7","6s Plus","6s","6 Plus","6","5s","5c","5","4s","4","3GS","3G","(original)"].map(m=>"iPhone "+m)

