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
        theme?: "light" | "dark";
        transparent?: boolean | string;
        direction?: "horizontal" | "vertical";
        "item-size"?: "compact" | "normal";
        "hide-chart"?: boolean | string;
        "line-chart-type"?: "Area" | "Line" | string;
        "show-hover"?: boolean | string;
      };
    }
  }
}
