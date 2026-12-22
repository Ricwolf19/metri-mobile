/**
 * App icons — backed by Iconoir (matches the metrifitness.com web barrel). Re-exported
 * under stable `<XIcon>` names so screens keep importing the same identifier and
 * pass `size` (px), `color`, and `strokeWidth`. Iconoir natively takes
 * width/height, so each icon is wrapped to accept our `size` prop and default to
 * `strokeWidth` 2. To add one, map another Iconoir icon here.
 */
import MetriMark from '@/assets/images/metri-mark.svg';
import { createElement, type ComponentType } from 'react';
import type { SvgProps } from 'react-native-svg';

import {
  Home,
  Bell,
  Activity,
  Book,
  Settings,
  Camera,
  NavArrowRight,
  NavArrowLeft,
  NavArrowDown,
  NavArrowUp,
  DataTransferBoth,
  FastArrowRight,
  Search,
  ShareAndroid,
  FireFlame,
  Droplet,
  Cutlery,
  LogOut,
  Gym,
  ShieldCheck,
  Lock,
  Plus,
  Minus,
  Prohibition,
  Check,
  // The inbox's "Mark as read" (a note, a step, a piece of news).
  DoubleCheck,
  Timer,
  Alarm,
  SkipNext,
  ClockRotateRight,
  Play,
  Xmark,
  StarSolid,
  Trash,
  EditPencil,
  Flask,
  Download,
  OpenNewWindow,
  Mail,
  Github,
  Apple,
  HelpCircle,
  InfoCircle,
  WarningTriangle,
  SmartphoneDevice,
  Menu,
  PlaySolid,
  Sparks,
  Pause,
  Expand,
  ScanQrCode,
  ScanBarcode,
  RotateCameraRight,
  // The exercise finish card's turn-over corner.
  FlipReverse,
  ViewGrid,
  VideoCamera,
  MediaImage,
  Eye,
  EyeClosed,
  ViewColumns2,
  MapPin,
  Undo,
  List,
  // Aliased: a bare `Map` import would shadow the global constructor here.
  Map as MapGlyph,
  CheckCircle,
  // The calculators' glyphs, as metrifitness.com's tools draw them (its `calcIcons.ts`).
  Calculator,
  Egg,
  Flash,
  GraphDown,
  Heart,
  PercentageCircle,
  Ruler,
  RulerArrows,
  Trophy,
  Weight,
  // The meals, a time of day each (`nutrition/meal-glyphs.ts`), and a plant-only meal.
  CoffeeCup,
  SunLight,
  HalfMoon,
  Cookie,
  Leaf,
  CloudSync,
  // A meal described in words (the add sheet's "Describe your meal").
  ChatLines,
  // The diary's shortcuts: a star not yet given, a meal's menu, a copy to other days.
  Star,
  MoreHoriz,
  Copy,
  Bookmark,
  // A module's data in and out (the Train and Nutrition tabs' data row).
  Database,
  WifiOff,
  // Where a food comes from, in the food search (`SourceTag`).
  BookStack,
  User,
  Globe,
} from 'iconoir-react-native';

/** Square size in px (maps to width + height). */
export type IconProps = SvgProps & {
  size?: number;
  color?: string;
  strokeWidth?: number;
};

type IconComponent = ComponentType<SvgProps>;

/**
 * The metri mark, tinted like any other icon. The asset paints with
 * `currentColor`, which react-native-svg resolves from the root `color` prop —
 * so the brand glyph takes the same `color`/`size` contract as the Iconoir set.
 * It is a solid glyph, so it ignores `strokeWidth` instead of pretending to
 * have a stroke.
 */
export const MetriIcon = ({ size = 24, color, strokeWidth: _stroke, ...props }: IconProps) =>
  createElement(MetriMark, { width: size, height: size, color, ...props });
MetriIcon.displayName = 'MetriIcon';

/** Wrap an Iconoir icon so it accepts our `size` (px) prop and the app's stroke weight. */
const sized = (Icon: IconComponent, name: string) => {
  const Wrapped = ({ size = 24, strokeWidth = 2, ...props }: IconProps) =>
    createElement(Icon, { width: size, height: size, strokeWidth, ...props });
  Wrapped.displayName = name;
  return Wrapped;
};

export const HomeIcon = sized(Home, 'HomeIcon');
export const BellIcon = sized(Bell, 'BellIcon');
export const ActivityIcon = sized(Activity, 'ActivityIcon');
export const BookIcon = sized(Book, 'BookIcon');
export const GearIcon = sized(Settings, 'GearIcon');
export const CameraIcon = sized(Camera, 'CameraIcon');
export const ChevronRightIcon = sized(NavArrowRight, 'ChevronRightIcon');
export const ChevronLeftIcon = sized(NavArrowLeft, 'ChevronLeftIcon');
export const ChevronDownIcon = sized(NavArrowDown, 'ChevronDownIcon');
export const ChevronUpIcon = sized(NavArrowUp, 'ChevronUpIcon');
export const SearchIcon = sized(Search, 'SearchIcon');
export const SwapIcon = sized(DataTransferBoth, 'SwapIcon');
export const SkipIcon = sized(FastArrowRight, 'SkipIcon');
export const ShareIcon = sized(ShareAndroid, 'ShareIcon');
export const FlameIcon = sized(FireFlame, 'FlameIcon');
export const DropletIcon = sized(Droplet, 'DropletIcon');
export const CutleryIcon = sized(Cutlery, 'CutleryIcon');
export const LogOutIcon = sized(LogOut, 'LogOutIcon');
export const DumbbellIcon = sized(Gym, 'DumbbellIcon');
export const PlusIcon = sized(Plus, 'PlusIcon');
export const MinusIcon = sized(Minus, 'MinusIcon');
/** "None, on purpose" — a set logged with no effort by choice (free mode). */
export const NoneIcon = sized(Prohibition, 'NoneIcon');
export const CheckIcon = sized(Check, 'CheckIcon');
export const DoubleCheckIcon = sized(DoubleCheck, 'DoubleCheckIcon');
export const TimerIcon = sized(Timer, 'TimerIcon');
/** The rest is over and the alarm rings: the docked timer's face once it reaches zero. */
export const AlarmIcon = sized(Alarm, 'AlarmIcon');
/** Skip the rest (a media "next", never the set's skip: that one marks a set missed). */
export const SkipNextIcon = sized(SkipNext, 'SkipNextIcon');
export const HistoryIcon = sized(ClockRotateRight, 'HistoryIcon');
export const PlayIcon = sized(Play, 'PlayIcon');
export const XIcon = sized(Xmark, 'XIcon');
export const StarIcon = sized(StarSolid, 'StarIcon');
export const TrashIcon = sized(Trash, 'TrashIcon');
export const EditIcon = sized(EditPencil, 'EditIcon');
export const FlaskIcon = sized(Flask, 'FlaskIcon');
export const DownloadIcon = sized(Download, 'DownloadIcon');
export const ExternalLinkIcon = sized(OpenNewWindow, 'ExternalLinkIcon');
export const MailIcon = sized(Mail, 'MailIcon');
export const GithubIcon = sized(Github, 'GithubIcon');
export const AppleIcon = sized(Apple, 'AppleIcon');
export const ShieldIcon = sized(ShieldCheck, 'ShieldIcon');
export const LockIcon = sized(Lock, 'LockIcon');
export const HelpIcon = sized(HelpCircle, 'HelpIcon');
export const InfoCircleIcon = sized(InfoCircle, 'InfoCircleIcon');
export const WarningIcon = sized(WarningTriangle, 'WarningIcon');
export const SmartphoneIcon = sized(SmartphoneDevice, 'SmartphoneIcon');
export const DragHandleIcon = sized(Menu, 'DragHandleIcon');
export const PlaySolidIcon = sized(PlaySolid, 'PlaySolidIcon');
export const SparksIcon = sized(Sparks, 'SparksIcon');
export const PauseIcon = sized(Pause, 'PauseIcon');
export const ExpandIcon = sized(Expand, 'ExpandIcon');
export const ScanQrIcon = sized(ScanQrCode, 'ScanQrIcon');
/** A food's barcode: the add sheet's scan tile. */
export const ScanBarcodeIcon = sized(ScanBarcode, 'ScanBarcodeIcon');
export const FlipCameraIcon = sized(RotateCameraRight, 'FlipCameraIcon');
export const FlipIcon = sized(FlipReverse, 'FlipIcon');
export const GridIcon = sized(ViewGrid, 'GridIcon');
export const VideoIcon = sized(VideoCamera, 'VideoIcon');
export const GalleryIcon = sized(MediaImage, 'GalleryIcon');
export const EyeIcon = sized(Eye, 'EyeIcon');
export const EyeOffIcon = sized(EyeClosed, 'EyeOffIcon');
export const CompareIcon = sized(ViewColumns2, 'CompareIcon');
/** "Near you": a Google Maps search (the web barrel's name too). */
export const MapPinIcon = sized(MapPin, 'MapPinIcon');
/** Back to something closed: a finished session reopened from its summary. */
export const UndoIcon = sized(Undo, 'UndoIcon');
/** The guides' topic browser and "On this page": a list of sections. */
export const ListIcon = sized(List, 'ListIcon');
/** The roadmap on metrifitness.com. */
export const MapIcon = sized(MapGlyph, 'MapIcon');
/** A guide read to its end. */
export const CheckCircleIcon = sized(CheckCircle, 'CheckCircleIcon');
/** The tools: one glyph per calculator (`CALC_META`), the web's where it is distinct. */
export const CalculatorIcon = sized(Calculator, 'CalculatorIcon');
export const EggIcon = sized(Egg, 'EggIcon');
export const ZapIcon = sized(Flash, 'ZapIcon');
export const TrendingDownIcon = sized(GraphDown, 'TrendingDownIcon');
export const HeartIcon = sized(Heart, 'HeartIcon');
export const PercentIcon = sized(PercentageCircle, 'PercentIcon');
export const RulerIcon = sized(Ruler, 'RulerIcon');
export const TapeIcon = sized(RulerArrows, 'TapeIcon');
export const TrophyIcon = sized(Trophy, 'TrophyIcon');
export const ScaleIcon = sized(Weight, 'ScaleIcon');
/** The meals' glyphs (`nutrition/meal-glyphs.ts`): breakfast, lunch, dinner, a snack. */
export const CoffeeIcon = sized(CoffeeCup, 'CoffeeIcon');
export const SunIcon = sized(SunLight, 'SunIcon');
export const MoonIcon = sized(HalfMoon, 'MoonIcon');
export const CookieIcon = sized(Cookie, 'CookieIcon');
/** Plant-only: the meal ideas' vegan filter. */
export const LeafIcon = sized(Leaf, 'LeafIcon');
/** Cloud sync: the menu's Account & sync entry, and its sheet's Sync row that opens the panel. */
export const CloudSyncIcon = sized(CloudSync, 'CloudSyncIcon');
/** A meal described in words: the add sheet's "Describe your meal" tile. */
export const ChatIcon = sized(ChatLines, 'ChatIcon');
/** A food not starred yet (`StarIcon` is the star given): the food detail's favourite toggle. */
export const StarOutlineIcon = sized(Star, 'StarOutlineIcon');
/** More options: a meal's menu on the Nutrition tab. */
export const MoreIcon = sized(MoreHoriz, 'MoreIcon');
/** A copy to other days: an entry, a meal, a day. */
export const CopyIcon = sized(Copy, 'CopyIcon');
/** Kept under a name to use again: a logged meal saved as a meal (the star is a favourite). */
export const BookmarkIcon = sized(Bookmark, 'BookmarkIcon');
/** A module's own data — export, import, fill it with AI: the data row on Train and Nutrition. */
export const DatabaseIcon = sized(Database, 'DatabaseIcon');
/** The phone is offline: the tab header's badge (`TabHeader`), never sync's state (`SyncLine`). */
export const WifiOffIcon = sized(WifiOff, 'WifiOffIcon');
/** A food from metri's built-in catalogue, in the food search (`SourceTag`). */
export const CatalogIcon = sized(BookStack, 'CatalogIcon');
/** The lifter's own: a food, a recipe or a meal they made, imported or saved (`SourceTag`). */
export const UserIcon = sized(User, 'UserIcon');
/** Found online: the opt-in online food search (`SourceTag`). */
export const GlobeIcon = sized(Globe, 'GlobeIcon');
