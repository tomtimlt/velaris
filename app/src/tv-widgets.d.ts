export {};

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "tv-economic-map": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement>,
        HTMLElement
      > & {
        theme?: "light" | "dark";
        transparent?: boolean | string;
      };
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
      "tv-world-market-summary": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement>,
        HTMLElement
      > & {
        view?: "map" | "list";
        "hide-view-toggle"?: boolean | string;
        "hide-legend"?: boolean | string;
        sort?: "performance" | "alphabetical";
        "hover-type"?: string;
        transparent?: boolean | string;
        theme?: "light" | "dark";
      };
    }
  }
}
