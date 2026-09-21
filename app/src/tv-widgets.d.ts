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
      "tv-ticker-tape": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement>,
        HTMLElement
      > & {
        symbols?: string;
        direction?: "horizontal" | "vertical";
        "item-size"?: "compact" | "normal" | "large";
        "hide-chart"?: boolean | string;
        transparent?: boolean | string;
        theme?: "light" | "dark";
      };
    }
  }
}
