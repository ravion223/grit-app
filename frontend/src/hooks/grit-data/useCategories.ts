import { useCallback, useMemo, useState } from 'react';
import { categoriesApi } from '../../api/categories';
import type { Category, CategoryCreate, CategoryUpdate } from '../../types';

interface UseCategoriesOptions {
  onCategoryArchived: (categoryId: number) => Promise<void>;
}

export function useCategories({ onCategoryArchived }: UseCategoriesOptions) {
  const [categories, setCategories] = useState<Category[]>([]);

  const activeCategories = useMemo(
    () => categories.filter((cat) => !cat.is_archived),
    [categories],
  );

  const createCategory = useCallback(async (data: CategoryCreate) => {
    const created = await categoriesApi.create(data);
    setCategories((prev) =>
      prev.some((cat) => cat.id === created.id)
        ? prev.map((cat) => (cat.id === created.id ? created : cat))
        : [...prev, created],
    );
    return created;
  }, []);

  const updateCategory = useCallback(
    async (id: number, data: CategoryUpdate) => {
      const updated = await categoriesApi.update(id, data);
      setCategories((prev) =>
        prev.map((cat) => (cat.id === id ? updated : cat)),
      );
      return updated;
    },
    [],
  );

  const archiveCategory = useCallback(
    async (id: number) => {
      const archived = await categoriesApi.archive(id);
      setCategories((prev) =>
        prev.map((cat) => (cat.id === id ? archived : cat)),
      );
      await onCategoryArchived(id);
    },
    [onCategoryArchived],
  );

  return {
    categories,
    setCategories,
    activeCategories,
    createCategory,
    updateCategory,
    archiveCategory,
  };
}
