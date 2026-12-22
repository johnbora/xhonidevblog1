export interface FrameProps {
  links: { href: string; label: string }[];
  path: string;
  /** The page fills the window and scrolls inside itself. */
  splashMode: boolean;
}
