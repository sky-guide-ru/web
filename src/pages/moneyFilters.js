// Фильтр «Доступность» в «Заработке» делит способы без пересечений: «сейчас» — можно начать (available и ready),
// «не хватает одного» — одной вещи или требования (в том числе докупки вроде лопаты), остальное — «пока закрыты».
export const availGroup = mt => (mt.available && mt.ready ? 'now' : Math.max(mt.missing?.length || 0, mt.missingHard || 0) <= 1 ? 'near' : 'locked');
