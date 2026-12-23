/** Who a Flex Friday is for, in the words its form uses. */
export function fridayAudience(friday: { type: string; gradeLevel?: number | null }) {
  switch (friday.type) {
    case "ALL_STUDENT":
      return "Everyone";
    case "GRADE_SPECIFIC":
      return friday.gradeLevel ? `Grade ${friday.gradeLevel}` : "One grade";
    case "PATHWAY_SPECIFIC":
      return "One pathway";
    default:
      return "Staff";
  }
}
