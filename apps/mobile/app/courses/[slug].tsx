import {
  courseGradeLabel,
  pathwayLabel,
  sentenceCaseEnum,
} from "~/apps/shared/labels";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@/lib/convex-react";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import { Section, Txt } from "@/components/ui";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";

export default function CourseDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const course = useQuery(api.courses.catalog.get, slug ? { slug } : "skip");

  return (
    <Screen title="Course">
      <DataBoundary data={course} missing="course">
        {(item: any) => {
          const grades = courseGradeLabel(item);
          const pathway = item.pathway ? pathwayLabel(item.pathway) ?? null : null;

          return (
            <View style={{ gap: spacing.lg }}>
              <View style={{ gap: spacing.md }}>
                <Txt variant="display" accessibilityRole="header">{item.title}</Txt>
                <Txt>
                  {[...new Set([item.department, pathway, grades ? `Grade ${grades}` : null, item.term ? sentenceCaseEnum(item.term) : null])].filter(Boolean).join(" · ")}
                </Txt>
              </View>

              {item.summary ? <CourseSection title="Overview" body={item.summary} /> : null}
              {item.prerequisitesText ? <CourseSection title="Prerequisites" body={item.prerequisitesText} /> : null}
              {item.majorTopics ? <CourseSection title="Topics" body={item.majorTopics} /> : null}
              {item.essentialSkills ? <CourseSection title="Skills you’ll build" body={item.essentialSkills} /> : null}
              {item.studentWorkload ? <CourseSection title="Student workload" body={item.studentWorkload} /> : null}

              {item.courseNumbers?.length ? (
                <Txt variant="caption" tone="muted">Course number {item.courseNumbers.join(", ")}</Txt>
              ) : null}
            </View>
          );
        }}
      </DataBoundary>
    </Screen>
  );
}

function CourseSection({ title, body }: { title: string; body: string }) {
  return (
    <Section title={title}>
      <Txt>{body}</Txt>
    </Section>
  );
}
