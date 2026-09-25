import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { ColorGradingPanel } from "./panels/ColorGradingPanel"
import { ColorPanel } from "./panels/ColorPanel"
import { HSLPanel } from "./panels/HSLPanel"
import { LutPanel } from "./panels/LutPanel"

/** Color section on desktop: the basics plus its collapsed sub-groups. */
export function ColorSection(): React.JSX.Element {
  const t = useT()

  return (
    <div className="flex flex-col gap-1">
      <ColorPanel />
      <Accordion type="multiple">
        <AccordionItem value="mix">
          <AccordionTrigger className="normal-case">{t("develop.panel-registry.color-mix")}</AccordionTrigger>
          <AccordionContent>
            <HSLPanel />
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="grading">
          <AccordionTrigger className="normal-case">{t("develop.panel-registry.grading")}</AccordionTrigger>
          <AccordionContent>
            <ColorGradingPanel compact={false} />
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="lut" className="border-b-0">
          <AccordionTrigger className="normal-case">{t("common.lut")}</AccordionTrigger>
          <AccordionContent>
            <LutPanel />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}
