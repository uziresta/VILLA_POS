export interface TemplateVariables {
  guest_name?: string;
  booking_ref?: string;
  property_name?: string;
  unit_name?: string;
  check_in_date?: string;
  check_out_date?: string;
  total_amount?: string;
  balance_due?: string;
}

export function renderMessageTemplate(
  template: string,
  vars: TemplateVariables
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const val = vars[key as keyof TemplateVariables];
    return val !== undefined && val !== "" ? val : `{{${key}}}`;
  });
}
