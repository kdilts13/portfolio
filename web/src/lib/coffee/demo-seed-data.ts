export type FlavorStatus = 'available' | 'unavailable' | 'hidden';
export type FlavorCategory = 'classic' | 'nutty-dessert' | 'fruit' | 'specialty';
export type Flavor = {
  id: string;
  name: string;
  category: FlavorCategory;
  status: FlavorStatus;
  hasSugarFreeOption: boolean;
};

export const categories: { id: FlavorCategory; label: string }[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'nutty-dessert', label: 'Nutty & Dessert' },
  { id: 'fruit', label: 'Fruit' },
  { id: 'specialty', label: 'Specialty' },
];

export const flavors: Flavor[] = [
  {
    id: 'vanilla',
    name: 'Vanilla',
    category: 'classic',
    status: 'available',
    hasSugarFreeOption: true,
  },
  {
    id: 'french-vanilla',
    name: 'French Vanilla',
    category: 'classic',
    status: 'available',
    hasSugarFreeOption: true,
  },
  {
    id: 'caramel',
    name: 'Caramel',
    category: 'classic',
    status: 'available',
    hasSugarFreeOption: true,
  },
  {
    id: 'salted-caramel',
    name: 'Salted Caramel',
    category: 'classic',
    status: 'unavailable',
    hasSugarFreeOption: false,
  },
  {
    id: 'white-chocolate',
    name: 'White Chocolate',
    category: 'classic',
    status: 'available',
    hasSugarFreeOption: false,
  },
  {
    id: 'hazelnut',
    name: 'Hazelnut',
    category: 'nutty-dessert',
    status: 'available',
    hasSugarFreeOption: true,
  },
  {
    id: 'pistachio',
    name: 'Pistachio',
    category: 'nutty-dessert',
    status: 'available',
    hasSugarFreeOption: false,
  },
  {
    id: 'butter-pecan',
    name: 'Butter Pecan',
    category: 'nutty-dessert',
    status: 'available',
    hasSugarFreeOption: false,
  },
  {
    id: 'english-toffee',
    name: 'English Toffee',
    category: 'nutty-dessert',
    status: 'available',
    hasSugarFreeOption: false,
  },
  {
    id: 'toasted-marshmallow',
    name: 'Toasted Marshmallow',
    category: 'nutty-dessert',
    status: 'available',
    hasSugarFreeOption: false,
  },
  {
    id: 'strawberry',
    name: 'Strawberry',
    category: 'fruit',
    status: 'available',
    hasSugarFreeOption: false,
  },
  {
    id: 'raspberry',
    name: 'Raspberry',
    category: 'fruit',
    status: 'available',
    hasSugarFreeOption: true,
  },
  { id: 'peach', name: 'Peach', category: 'fruit', status: 'available', hasSugarFreeOption: false },
  {
    id: 'blackberry',
    name: 'Blackberry',
    category: 'fruit',
    status: 'unavailable',
    hasSugarFreeOption: false,
  },
  {
    id: 'coconut',
    name: 'Coconut',
    category: 'fruit',
    status: 'available',
    hasSugarFreeOption: false,
  },
  {
    id: 'lavender',
    name: 'Lavender',
    category: 'specialty',
    status: 'available',
    hasSugarFreeOption: false,
  },
  {
    id: 'brown-sugar-cinnamon',
    name: 'Brown Sugar Cinnamon',
    category: 'specialty',
    status: 'available',
    hasSugarFreeOption: false,
  },
  {
    id: 'pumpkin-spice',
    name: 'Pumpkin Spice',
    category: 'specialty',
    status: 'hidden',
    hasSugarFreeOption: false,
  },
  {
    id: 'peppermint',
    name: 'Peppermint',
    category: 'specialty',
    status: 'available',
    hasSugarFreeOption: false,
  },
  {
    id: 'gingerbread',
    name: 'Gingerbread',
    category: 'specialty',
    status: 'hidden',
    hasSugarFreeOption: false,
  },
];
