export type User = {
  id: string;
  name: string;
  email: string;
};

export type CartItem = {
  id: string | number;
  name: string;
  price: number;
  cutUrl?: string;
  image?: string;
  quantity: number;
  isDrink?: boolean;
  isCombo?: boolean;
  isSide?: boolean;
};
