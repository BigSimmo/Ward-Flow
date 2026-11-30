export type PrintOptions = {
  isbar: boolean;
  beds: boolean;
  holds: boolean;
  signatures: boolean;
  highlightFirst: boolean;
  orientation: "landscape" | "portrait";
};

export const DEFAULT_PRINT_OPTIONS: PrintOptions = {
  isbar: false,
  beds: true,
  holds: true,
  signatures: true,
  highlightFirst: false,
  orientation: "landscape",
};
