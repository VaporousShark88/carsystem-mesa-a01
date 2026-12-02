import type { Icon, IconProps, IconWeight } from '@phosphor-icons/react';
// Cada icono se importa de su propio archivo: así el paquete final solo lleva los que se usan.
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise';
import { ArrowLeftIcon } from '@phosphor-icons/react/dist/csr/ArrowLeft';
import { ArrowRightIcon } from '@phosphor-icons/react/dist/csr/ArrowRight';
import { ArrowSquareOutIcon } from '@phosphor-icons/react/dist/csr/ArrowSquareOut';
import { CaretDownIcon } from '@phosphor-icons/react/dist/csr/CaretDown';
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

// Iconos de Phosphor (licencia MIT). Todos pasan por aquí para que compartan tamaño y grosor,
// y son decorativos: el texto de al lado dice lo mismo.
function crear(Componente: Icon, peso: IconWeight = 'bold') {
  return function Icono({ size = 18, ...props }: IconProps) {
    return <Componente size={size} weight={peso} aria-hidden="true" {...props} />;
  };
}

export type ComponenteIcono = ReturnType<typeof crear>;

export const IconoBuscar = crear(MagnifyingGlassIcon);
export const IconoFlecha = crear(ArrowRightIcon);
export const IconoAtras = crear(ArrowLeftIcon);
export const IconoCheck = crear(CheckIcon);
export const IconoCerrar = crear(XIcon);
export const IconoMenos = crear(MinusIcon);
export const IconoMas = crear(PlusIcon);
export const IconoAbajo = crear(CaretDownIcon);
export const IconoAviso = crear(WarningIcon, 'fill');
export const IconoReloj = crear(ClockIcon);
export const IconoVehiculo = crear(CarProfileIcon);
export const IconoTexto = crear(TextAaIcon);
export const IconoReiniciar = crear(ArrowCounterClockwiseIcon);
export const IconoUsuario = crear(UserIcon);
export const IconoVer = crear(EyeIcon);
export const IconoOcultar = crear(EyeSlashIcon);
export const IconoSalir = crear(SignOutIcon);
export const IconoEnlace = crear(ArrowSquareOutIcon);
export const IconoBandeja = crear(TrayIcon);
export const IconoPrecio = crear(TagIcon);
export const IconoHistorial = crear(ClockCounterClockwiseIcon);
export const IconoRecibo = crear(ReceiptIcon);
export const IconoIA = crear(SparkleIcon, 'fill');
export const IconoEnviar = crear(PaperPlaneTiltIcon);
export const IconoGanada = crear(TrophyIcon);
export const IconoPerdida = crear(XCircleIcon);
export const IconoEditar = crear(PencilSimpleIcon);
export const IconoMenu = crear(ListIcon);
export const IconoBarraLateral = crear(SidebarSimpleIcon);
export const IconoSol = crear(SunIcon);
export const IconoLuna = crear(MoonIcon);
export const IconoTienda = crear(StorefrontIcon);
export const IconoPaquete = crear(PackageIcon);
export const IconoMensaje = crear(ChatCircleTextIcon);
export const IconoDeshacer = crear(ArrowUUpLeftIcon);
