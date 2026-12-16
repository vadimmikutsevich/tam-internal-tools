export async function api(path, body) {
  const response = await fetch(
    `/api${path}`,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(data.error || "Ошибка запроса"), { status: response.status });
  return data;
}

export const isActive = (job) => job && ["running", "stopping"].includes(job.status);
