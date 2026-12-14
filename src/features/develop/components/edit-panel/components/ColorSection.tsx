import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { ColorGradingPanel } from "./panels/ColorGradingPanel"
import { ColorPanel } from "./panels/ColorPanel"
import { HSLPanel } from "./panels/HSLPanel"

/** Color section on desktop: the basics plus its collapsed sub-groups (LUT lives under Presets). */
export function ColorSection(): React.JSX.Element {
  const t = useT()

  return (
    <div className="flex flex-col gap-1">
      <ColorPanel />
      <Accordion type="multiple" className="-mx-4">
        <AccordionItem value="mix">
          <AccordionTrigger className="normal-case">{t("develop.panel-registry.color-mix")}</AccordionTrigger>
          <AccordionContent>
            <HSLPanel />
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="grading" className="border-b-0">
          <AccordionTrigger className="normal-case">{t("develop.panel-registry.grading")}</AccordionTrigger>
          <AccordionContent>
            <ColorGradingPanel compact={false} />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}
