import {
  Activity,
  ArrowRight,
  Bell,
  Box,
  Boxes,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CircleCheck,
  Clock,
  Code2,
  Copy,
  Eye,
  FileText,
  Filter,
  Folder,
  Globe,
  GripVertical,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LayoutTemplate,
  List,
  Moon,
  MoreHorizontal,
  PanelLeft,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  Users,
  Webhook,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const icons: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  file: FileText,
  layout: LayoutTemplate,
  image: ImageIcon,
  box: Box,
  components: Boxes,
  checkcircle: CircleCheck,
  calendar: Calendar,
  list: List,
  globe: Globe,
  settings: Settings,
  users: Users,
  shield: ShieldCheck,
  code: Code2,
  webhook: Webhook,
  activity: Activity,
  search: Search,
  plus: Plus,
  arrow: ArrowRight,
  chevron: ChevronRight,
  chevrons: ChevronsUpDown,
  down: ChevronDown,
  panel: PanelLeft,
  moon: Moon,
  sun: Sun,
  bell: Bell,
  x: X,
  check: Check,
  more: MoreHorizontal,
  upload: Upload,
  clock: Clock,
  edit: Pencil,
  grid: LayoutGrid,
  folder: Folder,
  filter: Filter,
  layers: Layers,
  grip: GripVertical,
  trash: Trash2,
  eye: Eye,
  copy: Copy,
};

export function Icon({
  name,
  size = 20,
  className,
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const Glyph = icons[name] ?? FileText;

  return (
    <Glyph
      width={size}
      height={size}
      strokeWidth={1.65}
      aria-hidden="true"
      className={cn("shrink-0", className)}
    />
  );
}
