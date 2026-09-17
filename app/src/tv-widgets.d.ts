export {};

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "tv-forex-table": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement>,
        HTMLElement
      > & {
        "displayed-value"?: "dailyChange" | "rate";
        heatmap?: boolean | string;
        theme?: "light" | "dark";
        transparent?: boolean | string;
      };
    }
  }
}
