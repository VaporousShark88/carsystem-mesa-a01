import type { Icon, IconProps, IconWeight } from '@phosphor-icons/react';
// Cada icono se importa de su propio archivo: así el paquete final solo lleva los que se usan.
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise';
import { ArrowLeftIcon } from '@phosphor-icons/react/dist/csr/ArrowLeft';
import { ArrowRightIcon } from '@phosphor-icons/react/dist/csr/ArrowRight';
import { ArrowSquareOutIcon } from '@phosphor-icons/react/dist/csr/ArrowSquareOut';
import { CaretDownIcon } from '@phosphor-icons/react/dist/csr/CaretDown';
import { ChartLineUpIcon } from '@phosphor-icons/react/dist/csr/ChartLineUp';
import { CarProfileIcon } from '@phosphor-icons/react/dist/csr/CarProfile';
import { CheckIcon } from '@phosphor-icons/react/dist/csr/Check';
import { ClockIcon } from '@phosphor-icons/react/dist/csr/Clock';
import { ClockCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ClockCounterClockwise';
import { EyeIcon } from '@phosphor-icons/react/dist/csr/Eye';
import { EyeSlashIcon } from '@phosphor-icons/react/dist/csr/EyeSlash';
import { MagnifyingGlassIcon } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import { MinusIcon } from '@phosphor-icons/react/dist/csr/Minus';
import { PaperPlaneTiltIcon } from '@phosphor-icons/react/dist/csr/PaperPlaneTilt';
import { PencilSimpleIcon } from '@phosphor-icons/react/dist/csr/PencilSimple';
import { PlusIcon } from '@phosphor-icons/react/dist/csr/Plus';
import { ReceiptIcon } from '@phosphor-icons/react/dist/csr/Receipt';
import { SignOutIcon } from '@phosphor-icons/react/dist/csr/SignOut';
import { SparkleIcon } from '@phosphor-icons/react/dist/csr/Sparkle';
import { TagIcon } from '@phosphor-icons/react/dist/csr/Tag';
import { TextAaIcon } from '@phosphor-icons/react/dist/csr/TextAa';
import { TrayIcon } from '@phosphor-icons/react/dist/csr/Tray';
import { TrophyIcon } from '@phosphor-icons/react/dist/csr/Trophy';
import { UserIcon } from '@phosphor-icons/react/dist/csr/User';
import { WarningIcon } from '@phosphor-icons/react/dist/csr/Warning';
import { WhatsappLogoIcon } from '@phosphor-icons/react/dist/csr/WhatsappLogo';
import { XIcon } from '@phosphor-icons/react/dist/csr/X';
import { XCircleIcon } from '@phosphor-icons/react/dist/csr/XCircle';
import { ArrowUUpLeftIcon } from '@phosphor-icons/react/dist/csr/ArrowUUpLeft';
import { ChatCircleTextIcon } from '@phosphor-icons/react/dist/csr/ChatCircleText';
import { ListIcon } from '@phosphor-icons/react/dist/csr/List';
import { MoonIcon } from '@phosphor-icons/react/dist/csr/Moon';
import { PackageIcon } from '@phosphor-icons/react/dist/csr/Package';
import { SidebarSimpleIcon } from '@phosphor-icons/react/dist/csr/SidebarSimple';
import { StorefrontIcon } from '@phosphor-icons/react/dist/csr/Storefront';
import { SunIcon } from '@phosphor-icons/react/dist/csr/Sun';
import { CopyIcon } from '@phosphor-icons/react/dist/csr/Copy';
import { MegaphoneIcon } from '@phosphor-icons/react/dist/csr/Megaphone';
import { QuestionIcon } from '@phosphor-icons/react/dist/csr/Question';
import { UsersThreeIcon } from '@phosphor-icons/react/dist/csr/UsersThree';

// Iconos de Phosphor (licencia MIT). Todos pasan por aquí para que compartan tamaño y grosor,
// y son decorativos: el texto de al lado dice lo mismo.
function crear(Componente: Icon, peso: IconWeight = 'bold') {
  return function Icono({ size = 18, ...props }: IconProps) {
    return <Componente size={size} weight={peso} aria-hidden="true" {...props} />;
  };
}

export type ComponenteIcono = ReturnType<typeof crear>;

export const IconoBuscar = /* @__PURE__ */ crear(MagnifyingGlassIcon);
export const IconoFlecha = /* @__PURE__ */ crear(ArrowRightIcon);
export const IconoAtras = /* @__PURE__ */ crear(ArrowLeftIcon);
export const IconoCheck = /* @__PURE__ */ crear(CheckIcon);
export const IconoCerrar = /* @__PURE__ */ crear(XIcon);
export const IconoMenos = /* @__PURE__ */ crear(MinusIcon);
export const IconoMas = /* @__PURE__ */ crear(PlusIcon);
export const IconoAbajo = /* @__PURE__ */ crear(CaretDownIcon);
export const IconoAviso = /* @__PURE__ */ crear(WarningIcon, 'fill');
export const IconoReloj = /* @__PURE__ */ crear(ClockIcon);
export const IconoVehiculo = /* @__PURE__ */ crear(CarProfileIcon);
export const IconoTexto = /* @__PURE__ */ crear(TextAaIcon);
export const IconoReiniciar = /* @__PURE__ */ crear(ArrowCounterClockwiseIcon);
export const IconoUsuario = /* @__PURE__ */ crear(UserIcon);
export const IconoVer = /* @__PURE__ */ crear(EyeIcon);
export const IconoOcultar = /* @__PURE__ */ crear(EyeSlashIcon);
export const IconoSalir = /* @__PURE__ */ crear(SignOutIcon);
export const IconoEnlace = /* @__PURE__ */ crear(ArrowSquareOutIcon);
export const IconoBandeja = /* @__PURE__ */ crear(TrayIcon);
export const IconoPrecio = /* @__PURE__ */ crear(TagIcon);
export const IconoHistorial = /* @__PURE__ */ crear(ClockCounterClockwiseIcon);
export const IconoRecibo = /* @__PURE__ */ crear(ReceiptIcon);
export const IconoIA = /* @__PURE__ */ crear(SparkleIcon, 'fill');
export const IconoEnviar = /* @__PURE__ */ crear(PaperPlaneTiltIcon);
export const IconoGanada = /* @__PURE__ */ crear(TrophyIcon);
export const IconoPerdida = /* @__PURE__ */ crear(XCircleIcon);
export const IconoEditar = /* @__PURE__ */ crear(PencilSimpleIcon);
export const IconoTablero = /* @__PURE__ */ crear(ChartLineUpIcon);
export const IconoMenu = /* @__PURE__ */ crear(ListIcon);
export const IconoBarraLateral = /* @__PURE__ */ crear(SidebarSimpleIcon);
export const IconoSol = /* @__PURE__ */ crear(SunIcon);
export const IconoLuna = /* @__PURE__ */ crear(MoonIcon);
export const IconoTienda = /* @__PURE__ */ crear(StorefrontIcon);
export const IconoPaquete = /* @__PURE__ */ crear(PackageIcon);
export const IconoMensaje = /* @__PURE__ */ crear(ChatCircleTextIcon);
export const IconoDeshacer = /* @__PURE__ */ crear(ArrowUUpLeftIcon);
export const IconoCampanas = /* @__PURE__ */ crear(MegaphoneIcon);
export const IconoCartera = /* @__PURE__ */ crear(UsersThreeIcon);
export const IconoAyuda = /* @__PURE__ */ crear(QuestionIcon);
export const IconoCopiar = /* @__PURE__ */ crear(CopyIcon);
export const IconoWhatsApp = /* @__PURE__ */ crear(WhatsappLogoIcon);
