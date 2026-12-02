import type { Icon, IconProps, IconWeight } from '@phosphor-icons/react';
// Cada icono se importa de su propio archivo: así el paquete final solo lleva los que se usan.
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise';
import { ArrowRightIcon } from '@phosphor-icons/react/dist/csr/ArrowRight';
import { CaretDownIcon } from '@phosphor-icons/react/dist/csr/CaretDown';
import { CarProfileIcon } from '@phosphor-icons/react/dist/csr/CarProfile';
import { CheckIcon } from '@phosphor-icons/react/dist/csr/Check';
import { ClockIcon } from '@phosphor-icons/react/dist/csr/Clock';
import { MagnifyingGlassIcon } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import { MinusIcon } from '@phosphor-icons/react/dist/csr/Minus';
import { PlusIcon } from '@phosphor-icons/react/dist/csr/Plus';
import { TextAaIcon } from '@phosphor-icons/react/dist/csr/TextAa';
import { WarningIcon } from '@phosphor-icons/react/dist/csr/Warning';
import { XIcon } from '@phosphor-icons/react/dist/csr/X';

// Iconos de Phosphor (licencia MIT). Todos pasan por aquí para que compartan tamaño y grosor,
// y son decorativos: el texto de al lado dice lo mismo.
function crear(Componente: Icon, peso: IconWeight = 'bold') {
  return function Icono({ size = 18, ...props }: IconProps) {
    return <Componente size={size} weight={peso} aria-hidden="true" {...props} />;
  };
}

export const IconoBuscar = crear(MagnifyingGlassIcon);
export const IconoFlecha = crear(ArrowRightIcon);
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
