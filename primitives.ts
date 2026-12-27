// Primitivos sem estilo e acessíveis: Dialog/Sheet, Menu e Tabs sobre o Alpine; NativeDialog e NativeMenu sem ele.
export {
  Dialog, DialogTrigger, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose,
  Menu, MenuTrigger, MenuContent, MenuItem, MenuSeparator,
  Tabs, TabsList, TabsTrigger, TabsContent,
} from './src/primitives/index'
export type { PrimitiveProps, DialogProps, DialogContentProps, MenuItemProps, TabsProps, TabsValueProps } from './src/primitives/index'
export { NativeDialog, NativeMenu, NativeDialogFallback, NATIVE_DIALOG_FALLBACK_JS } from './src/primitives/native'
export type { NativeDialogProps, NativeMenuItem, NativeMenuProps } from './src/primitives/native'
