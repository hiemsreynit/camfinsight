import type { CarriedFile } from "./bill-form";

let carried: CarriedFile | null = null;

export const carryFile = (file: CarriedFile | null) => {
  carried = file;
};

/** The carried file, left in the slot: the form that opens reads it while rendering and empties the slot after mounting */
export const peekCarriedFile = (): CarriedFile | null => carried;

export const clearCarriedFile = () => {
  carried = null;
};
