import { courseGradeLabel } from "~/apps/shared/labels";
import { useState } from "react";
import { View } from "react-native";
import { Check } from "lucide-react-native";
import { router } from "expo-router";
import { useQuery } from "@/lib/convex-react";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import { CompactSearchField, FilterChip, ListRow, RowGroup, Sheet, SkeletonRows } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";

const pathways = [
  { label: "All pathways", value: "ALL" },
  { label: "Engineering", value: "ENGINEERING" },
  { label: "IT", value: "INFORMATION_TECHNOLOGY" },
  { label: "Health", value: "HEALTH_SCIENCE" },
] as const;

const grades = ["ALL", "9", "10", "11", "12"] as const;

type Filter = {
  title: string;
  value: string;
  options: { label: string; short: string; value: string }[];
  onChange: (value: string) => void;
};

export default function CoursesScreen() {
  const user = useCurrentUser();
  const [query, setQuery] = useState("");
  const [pathway, setPathway] = useState<(typeof pathways)[number]["value"]>("ALL");
  const [grade, setGrade] = useState<(typeof grades)[number]>("ALL");
  const [department, setDepartment] = useState("ALL");
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const { color } = useTheme();

  const catalogMetadata = useQuery(api.courses.catalog.listDepartments, {});
  const courses = useQuery(api.courses.catalog.list, {
    q: query.trim() || undefined,
    pathway: pathway === "ALL" ? undefined : pathway,
    gradeLevel: grade === "ALL" ? undefined : Number(grade),
    department: department === "ALL" ? undefined : department,
    limit: 200,
  });

  const filters: Filter[] = [
    {
      title: "Pathway",
      value: pathway,
      options: pathways.map(({ label, value }) => ({ label, short: label, value })),
      onChange: (value) => setPathway(value as typeof pathway),
    },
    {
      title: "Grade",
      value: grade,
      options: grades.map((value) => ({
        label: value === "ALL" ? "All grades" : `Grade ${value}${value === String(user?.gradeLevel) ? " (yours)" : ""}`,
        short: `Grade ${value}`,
        value,
      })),
      onChange: (value) => setGrade(value as typeof grade),
    },
    {
      title: "Department",
      value: department,
      options: ["ALL", ...(catalogMetadata?.departments ?? [])].map((value) => ({ label: value === "ALL" ? "All departments" : value, short: value, value })),
      onChange: setDepartment,
    },
  ];
  const shown = filters.find((filter) => filter.title === openFilter);

  return (
    <Screen
      header={<AppDetailHeader title="Courses" />}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: spacing.lg }}
    >
      <CompactSearchField
        accessibilityLabel="Search courses"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Search courses"
        returnKeyType="search"
        value={query}
        onChangeText={setQuery}
        onClear={() => setQuery("")}
      />
      <View style={{ flexDirection: "row", gap: 6 }}>
        {filters.map((filter) => (
          <FilterChip
            quiet
            key={filter.title}
            label={filter.value === "ALL" ? filter.title : filter.options.find((option) => option.value === filter.value)?.short ?? filter.value}
            selected={filter.value !== "ALL"}
            menu
            onPress={() => setOpenFilter(filter.title)}
          />
        ))}
      </View>

      <DataBoundary data={courses} emptyTitle="No courses match these filters" skeleton={<SkeletonRows count={9} picture={false} />}>
        {(items) => (
          <RowGroup inset={spacing.lg}>
            {items.map((course: any) => <CourseRow key={course.id} course={course} />)}
          </RowGroup>
        )}
      </DataBoundary>

      <Sheet open={!!shown} onClose={() => setOpenFilter(null)} title={shown?.title} scrollable={(shown?.options.length ?? 0) > 6}>
        <RowGroup inset={spacing.lg}>
          {(shown?.options ?? []).map((option) => (
            <ListRow
              key={option.value}
              title={option.label}
              trailing={option.value === shown?.value ? <Check size={18} color={color("primary")} strokeWidth={1.75} /> : null}
              onPress={() => {
                shown?.onChange(option.value);
                setOpenFilter(null);
              }}
            />
          ))}
        </RowGroup>
      </Sheet>
    </Screen>
  );
}

function CourseRow({ course }: { course: any }) {
  const grades = courseGradeLabel(course);
  return <ListRow title={course.title} titleLines={2} value={grades ? `Gr ${grades.replace("-", "–")}` : undefined} accessibilityLabel={[course.title, course.department, grades ? `grade ${grades}` : null].filter(Boolean).join(", ")} onPress={() => router.push(`/courses/${course.slug}`)} />;
}
