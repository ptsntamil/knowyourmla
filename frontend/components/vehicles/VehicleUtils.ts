export function categorizeVehicle(name: string): "2-Wheeler" | "4-Wheeler" | "Heavy/Commercial" | "Others" {
  const lowerName = name.toLowerCase();

  if (lowerName.match(/(tractor|lorry|truck|jcb|bus|crane|dumper|tipper|trailer)/)) {
    return "Heavy/Commercial";
  }

  if (lowerName.match(/(car|jeep|suv|innova|scorpio|fortuner|bolero|swift|creta|audi|bmw|benz|honda city|xuv|safari|alto|maruti|hyundai|toyota|kia|mahindra|tata|tesla|volvo|lexus|land rover|range rover|jaguar|porsche|skoda|volkswagen|ford|nissan|renault|thar|ertiga|brezza|dzire|baleno|i20|i10|verna|venue|seltos|sonet|nexon|harrier|\bmg\b|\bmini\b)/)) {
    return "4-Wheeler";
  }

  if (lowerName.match(/(bike|scooter|motorcycle|tvs|bullet|splendor|activa|honda|bajaj|yamaha|royal enfield|pulsar|dio|jupiter|apache|ola electric)/)) {
    return "2-Wheeler";
  }

  return "Others";
}

export function extractVehicles(mla: any) {
  const assets = mla.vehicle_assets || {};
  let allVehicles: any[] = [];
  
  ['self', 'spouse', 'dependent1', 'dependent2', 'dependent3'].forEach(owner => {
    if (assets[owner] && Array.isArray(assets[owner])) {
      const ownerVehicles = assets[owner].map((v: any) => ({
        ...v,
        ownerType: owner,
        category: categorizeVehicle(v.name || v.raw_text || "")
      }));
      allVehicles = [...allVehicles, ...ownerVehicles];
    }
  });
  
  return allVehicles;
}
