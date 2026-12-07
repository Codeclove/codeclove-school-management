/**
 * Tab: Appearance — theme mode, accent color, layout width, density, and UI scale.
 */

import { useEffect, useRef } from 'react'
import { Palette, Maximize2, Sun, Moon, Monitor, Check } from 'lucide-react'
import type { UseFormRegister, UseFormSetValue, UseFormWatch } from 'react-hook-form'
import type { CodeCloveSettings, AppearanceSettings } from '@/api/settings'
import { FormGroup, FormGroupHeader, FormSelect } from '../components/SettingsFormPrimitives'
import { Card } from '@/components/ui'
import { cn } from '@/lib/utils'
import { __ } from '@/lib/i18n'

type Register = UseFormRegister<CodeCloveSettings>

const LAYOUT_OPTIONS = [
  { value: 'fluid', label: __( 'Fluid — full width', 'codeclove-school-management' ) },
  { value: 'boxed', label: __( 'Boxed — max width', 'codeclove-school-management' ) },
]

const DENSITY_OPTIONS = [
  { value: 'comfortable', label: __( 'Comfortable', 'codeclove-school-management' ) },
  { value: 'compact',     label: __( 'Compact', 'codeclove-school-management' ) },
]

const UI_SCALE_OPTIONS = [
  { value: '80%',  label: __( '80% — Compact', 'codeclove-school-management' ) },
  { value: '90%',  label: __( '90% — Dense', 'codeclove-school-management' ) },
  { value: '100%', label: __( '100% — Standard (Default)', 'codeclove-school-management' ) },
  { value: '110%', label: __( '110% — Large text', 'codeclove-school-management' ) },
  { value: '125%', label: __( '125% — High readability', 'codeclove-school-management' ) },
  { value: '150%', label: __( '150% — Maximum zoom', 'codeclove-school-management' ) },
]

const MODES = [
  { value: 'light' as const,  label: __( 'Light', 'codeclove-school-management' ),  icon: Sun },
  { value: 'dark' as const,   label: __( 'Dark', 'codeclove-school-management' ),   icon: Moon },
  { value: 'system' as const, label: __( 'System', 'codeclove-school-management' ), icon: Monitor },
]

const THEME_COLORS = [
  { value: 'classic_indigo' as const, label: __( 'Classic', 'codeclove-school-management' ),  hex: '#5e5bf2' },
  { value: 'sky_blue' as const,       label: __( 'Sky Blue', 'codeclove-school-management' ), hex: '#2269e3' },
  { value: 'sunset_orange' as const,  label: __( 'Sunset', 'codeclove-school-management' ),   hex: '#d64f1a' },
  { value: 'sunny_gold' as const,     label: __( 'Gold', 'codeclove-school-management' ),     hex: '#d98a00' },
  { value: 'fresh_mint' as const,     label: __( 'Mint', 'codeclove-school-management' ),     hex: '#158f49' },
  { value: 'playful_violet' as const, label: __( 'Violet', 'codeclove-school-management' ),   hex: '#8a3ffc' },
  { value: 'fun_pink' as const,       label: __( 'Pink', 'codeclove-school-management' ),     hex: '#d12377' },
]

interface AppearanceTabProps {
  register: Register
  setValue: UseFormSetValue<CodeCloveSettings>
  watch: UseFormWatch<CodeCloveSettings>
  setTheme: (theme: string) => void
}

export function AppearanceTab({ register, setValue, watch, setTheme }: AppearanceTabProps) {
  const currentMode = watch('appearance.mode') as string | undefined
  const currentColor = (watch('appearance.theme_color') as string | undefined) || 'classic_indigo'
  const currentScale = (watch('appearance.ui_scale') as string | undefined) || '100%'
  const previewedRef = useRef(false)

  // Keep live DOM preview synchronized (and revert cleanly on form reset/discard)
  useEffect(() => {
    if (!previewedRef.current) return
    document.documentElement.setAttribute('data-theme-color', currentColor)
    document.documentElement.style.setProperty('--codeclove-view-scale', currentScale)
  }, [currentColor, currentScale])

  function handleModeChange(mode: AppearanceSettings['mode']) {
    setValue('appearance.mode', mode, { shouldDirty: true })
    setTheme(mode)
  }

  function handleColorChange(color: AppearanceSettings['theme_color']) {
    previewedRef.current = true
    setValue('appearance.theme_color', color, { shouldDirty: true })
    document.documentElement.setAttribute('data-theme-color', color)
  }

  function handleScaleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    previewedRef.current = true
    const scale = e.target.value as NonNullable<AppearanceSettings['ui_scale']>
    setValue('appearance.ui_scale', scale, { shouldDirty: true })
    document.documentElement.style.setProperty('--codeclove-view-scale', scale)
  }

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-5">
        <FormGroupHeader
          title={__( 'Theme & Accent Color', 'codeclove-school-management' )}
          description={__( 'Color scheme and primary brand accent.', 'codeclove-school-management' )}
          icon={Palette}
        />

        <div className="space-y-2">
          <span className="block text-sm font-medium text-text">
            {__( 'Theme Mode', 'codeclove-school-management' )}
          </span>
          <div className="flex gap-2 flex-wrap">
            {MODES.map(({ value, label, icon: Icon }) => {
              const active = currentMode === value
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleModeChange(value)}
                  className={cn(
                    'flex-1 min-w-[90px] h-9 px-4 rounded-lg border text-sm font-medium transition-colors duration-150',
                    'flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring',
                    active
                      ? 'border-brand bg-brand-dim text-brand font-semibold shadow-2xs'
                      : 'border-border bg-bg-surface text-text-muted hover:border-border-strong hover:text-text'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
          <input type="hidden" {...register('appearance.mode')} />
        </div>

        <div className="pt-4 border-t border-border space-y-2">
          <span className="block text-sm font-medium text-text">
            {__( 'Accent Color', 'codeclove-school-management' )}
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
            {THEME_COLORS.map(({ value, label, hex }) => {
              const active = currentColor === value
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleColorChange(value)}
                  className={cn(
                    'flex flex-col items-center gap-2 p-3 rounded-lg border text-sm font-medium transition-colors duration-150',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring',
                    active
                      ? 'border-brand bg-brand-dim/30 ring-1 ring-brand text-text font-semibold'
                      : 'border-border bg-bg-surface hover:border-border-strong text-text-muted hover:text-text'
                  )}
                >
                  <span
                    className="relative h-6 w-6 rounded-full border border-black/10 dark:border-white/20 shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: hex }}
                  >
                    {active && (
                      <Check size={12} className="text-white drop-shadow-sm" strokeWidth={2.5} />
                    )}
                  </span>
                  <span className="text-xs truncate max-w-full">{label}</span>
                </button>
              )
            })}
          </div>
          <input type="hidden" {...register('appearance.theme_color')} />
        </div>
      </Card>

      <FormGroup
        title={__( 'Density & Display Scale', 'codeclove-school-management' )}
        description={__( 'Interface width, spacing, and text magnification.', 'codeclove-school-management' )}
        icon={Maximize2}
      >
        <FormSelect
          label={__( 'Layout Density', 'codeclove-school-management' )}
          name="appearance.layout"
          register={register}
          options={LAYOUT_OPTIONS}
        />
        <FormSelect
          label={__( 'Sidebar Density', 'codeclove-school-management' )}
          name="appearance.sidebar_density"
          register={register}
          options={DENSITY_OPTIONS}
        />
        <FormSelect
          label={__( 'Table Density', 'codeclove-school-management' )}
          name="appearance.table_density"
          register={register}
          options={DENSITY_OPTIONS}
        />
        <FormSelect
          label={__( 'Display Scale', 'codeclove-school-management' )}
          name="appearance.ui_scale"
          register={register}
          options={UI_SCALE_OPTIONS}
          onChange={handleScaleChange}
        />
      </FormGroup>
    </div>
  )
}
