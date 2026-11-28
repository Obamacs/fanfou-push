declare global {
  interface AMapLocation {
    lng: number;
    lat: number;
  }

  interface AMapGeocodeResult {
    geocodes: Array<{ location: AMapLocation }>;
  }

  interface AMapMap {
    setCenter(center: unknown): void;
    setZoom(zoom: number): void;
    clearMap(): void;
    destroy(): void;
    add(marker: AMapMarker): void;
    setFitView(
      overlays?: AMapMarker[],
      immediately?: boolean,
      avoid?: [number, number, number, number]
    ): void;
  }

  interface AMapMarker {
    getPosition(): unknown;
    on(event: "click", handler: () => void): void;
  }

  interface AMapInfoWindow {
    setContent(content: string): void;
    open(map: AMapMap, position: unknown): void;
  }

  interface AMapGeocoder {
    getLocation(
      cityName: string,
      callback: (status: string, result: AMapGeocodeResult) => void
    ): void;
  }

  interface AMapConstructor {
    Map: new (
      container: HTMLDivElement,
      options: { zoom: number; center?: [number, number]; mapStyle: string }
    ) => AMapMap;
    Marker: new (options: {
      position: [number, number];
      title?: string;
      content?: HTMLElement;
      extData?: unknown;
      map?: AMapMap;
    }) => AMapMarker;
    Geocoder: new (options: { city: string }) => AMapGeocoder;
    InfoWindow: new (options: {
      content?: string;
      offset: unknown;
      isCustom?: boolean;
      autoMove?: boolean;
    }) => AMapInfoWindow;
    Pixel: new (x: number, y: number) => unknown;
  }

  interface Window {
    AMap: AMapConstructor;
  }
}

export {};
