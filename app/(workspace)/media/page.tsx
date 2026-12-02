import type { Metadata } from "next";
import { MediaLibraryView } from "@/features/media/media-library";

export const metadata: Metadata = {
  title: "Media Library",
};

export default function MediaLibraryPage() {
  return <MediaLibraryView />;
}
