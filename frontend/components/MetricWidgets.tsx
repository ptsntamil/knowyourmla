"use client";

import { useSyncExternalStore } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import Badge from "@/components/ui/Badge";

const emptySubscribe = () => () => {};

export function AttendanceWidget() {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const data = [{ name: "Attendance", value: 90 }, { name: "Remaining", value: 10 }];
  const COLORS = ["#164C45", "#E5E7EB"];

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 flex flex-col items-center">
      <div className="flex justify-between w-full mb-4 items-center">
        <h3 className="font-bold text-brand-green text-sm">Attendance Rating</h3>
        <Badge variant="slate" size="xs">Coming Soon</Badge>
      </div>
      <div className="h-40 w-40 relative">
        {mounted && (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={70}
                paddingAngle={5}
                dataKey="value"
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        )}
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-3xl font-black text-brand-dark">90%</span>
        </div>
      </div>
    </div>
  );
}

export function QuestionsWidget() {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 h-full flex flex-col">
      <div className="flex justify-between w-full mb-4 items-center">
        <h3 className="font-bold text-brand-green text-sm">Questions Asked</h3>
        <Badge variant="slate" size="xs">Coming Soon</Badge>
      </div>
      <div className="mt-auto pb-4">
        <span className="text-5xl font-black text-brand-gold">18</span>
        <p className="text-slate-500 font-bold mt-1 text-xs">Questions Asked</p>
      </div>
    </div>
  );
}
