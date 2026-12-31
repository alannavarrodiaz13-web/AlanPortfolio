// Keep the previous destination name as an alias for saved collections and links.
export const destinationName=name=>typeof name==='string'&&name.trim().toLowerCase()==='catalunya'?'Spain':name
export const destinationKey=name=>typeof name==='string'?destinationName(name).trim().toUpperCase():''
