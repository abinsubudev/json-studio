// The page opens with this, so there is something to try straight away.
export const SAMPLE = `{
  "status": "ok",
  "generated_at": "2026-12-29T09:30:00Z",
  "shop": {
    "name": "Malabar Spice House",
    "city": "Kozhikode",
    "open": true,
    "brand_color": "#00965F",
    "website": "https://malabarspice.example"
  },
  "orders": [
    {
      "id": 1041,
      "customer": { "name": "Anjali Menon", "phone": "+91 90000 00001" },
      "total": 1240.50,
      "paid": true,
      "placed_at": 1798450200,
      "items": ["Black pepper 250g", "Cardamom 100g"]
    },
    {
      "id": 1042,
      "customer": { "name": "Fahad Rahman", "phone": "+91 90000 00002" },
      "total": 560,
      "paid": false,
      "placed_at": 1798528500,
      "items": ["Clove 100g"],
      "note": "Call before delivery"
    },
    {
      "id": 1043,
      "customer": { "name": "Sara Thomas", "phone": "+91 90000 00003" },
      "total": 2310,
      "paid": true,
      "placed_at": 1798534800,
      "items": ["Cinnamon 200g", "Nutmeg 100g", "Turmeric 500g"],
      "coupon": null
    }
  ],
  "page": { "number": 1, "size": 3, "total": 47 }
}
`;

export const SAMPLE_CHANGED = SAMPLE
    .replace('"open": true', '"open": false')
    .replace('"total": 560,\n      "paid": false', '"total": 610,\n      "paid": true')
    .replace('["Clove 100g"]', '["Clove 100g", "Star anise 50g"]')
    .replace(',\n      "coupon": null', "")
    .replace(/    \{\n      "id": 1041[\s\S]*?\n    \},\n/, "")
    .replace('"total": 47', '"total": 46');
