"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Project } from "@/lib/api";

export default function Projects() {
  const [projects, setProjects] = useState<Project[]>([]);
  useEffect(() => { api<Project[]>("/projects").then(setProjects).catch(() => {}); }, []);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-night">Projets</h1>
      <ul className="grid gap-3 md:grid-cols-2">
        {projects.map((p) => (
          <li key={p.id}><Link href={`/projects/${p.id}`} className="card block hover:border-electric">
            <div className="font-medium">{p.name}</div><div className="text-sm text-gray-500">{p.description}</div>
          </Link></li>
        ))}
      </ul>
      {projects.length === 0 && <p className="text-sm text-gray-500">Créez un projet depuis le tableau de bord.</p>}
    </div>
  );
}
