/** The words of "Please confirm your beds", apart from the send path so a screen that only checks whether a ward was asked loads no more. */
export type WardAsk = { title: string; message: string };

export const ASK_CONFIRM_BEDS: WardAsk = {
  title: "Please confirm your beds",
  message: "Check your bed numbers, then tap Beds still correct or update them.",
};
