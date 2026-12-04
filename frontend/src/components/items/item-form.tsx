'use client';

import { useEffect, useState, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X, Trash2, Camera, ImagePlus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TreeSelect } from './tree-select';
import { useCategoryTree, useLocationTree } from '@/lib/hooks/use-trees';
import { useCreateItem, useUpdateItem, useDeleteItem, useUploadImage } from '@/lib/hooks/use-items';
import type { Item, ItemType } from '@/lib/types';

// Form validation schema
const itemFormSchema = z.object({
  name: z.string().min(1, '请输入物品名称'),
  category: z.number().optional().nullable(),
  location: z.number({ error: '请选择库位' }),
  type: z.enum(['reusable', 'consumable'], { error: '请选择物品类型' }),
  quantity: z.number().min(0, '数量不能为负数').optional().nullable(),
  unit: z.string().optional(),
  description: z.string().optional(),
}).refine(
  (data) => {
    // consumable type requires quantity
    if (data.type === 'consumable' && (data.quantity === undefined || data.quantity === null)) {
      return false;
    }
    return true;
  },
  {
    message: '消耗品必须填写数量',
    path: ['quantity'],
  }
);

type ItemFormData = z.infer<typeof itemFormSchema>;

interface ItemFormProps {
  item?: Item;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function ItemForm({ item, open, onOpenChange, onSuccess }: ItemFormProps) {
  const isEditing = !!item;
  const { data: categories, isLoading: categoriesLoading } = useCategoryTree();
  const { data: locations, isLoading: locationsLoading } = useLocationTree();
  const { mutate: createItem, isPending: isCreating } = useCreateItem();
  const { mutate: updateItem, isPending: isUpdating } = useUpdateItem();
  const { mutate: deleteItem, isPending: isDeleting } = useDeleteItem();
  const { mutate: uploadImage, isPending: isUploadingImage } = useUploadImage();
  const [itemImage, setItemImage] = useState<File | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const isPending = isCreating || isUpdating || isDeleting || isUploadingImage;

  // Handle delete item
  const handleDelete = () => {
    if (!item) return;
    deleteItem(item.id, {
      onSuccess: () => {
        onOpenChange(false);
        onSuccess?.();
      },
    });
  };

  const form = useForm<ItemFormData>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: {
      name: '',
      category: null,
      location: undefined,
      type: 'reusable',
      quantity: null,
      unit: '',
      description: '',
    },
  });

  const watchType = form.watch('type');

  // Reset form when dialog opens/closes or item changes
  useEffect(() => {
    if (open) {
      setItemImage(null);
      
      if (item) {
        form.reset({
          name: item.name,
          category: item.category || null,
          location: item.location,
          type: (item.item_type || item.type || 'reusable') as ItemType,
          quantity: item.quantity ?? null,
          unit: item.unit || '',
          description: item.description || '',
        });
      } else {
        form.reset({
          name: '',
          category: null,
          location: undefined,
          type: 'reusable',
          quantity: null,
          unit: '',
          description: '',
        });
      }
    }
  }, [open, item, form]);

  const onSubmit = (data: ItemFormData) => {
    if (isEditing && item) {
      // Update existing item - only send editable fields
      const updateData: Record<string, unknown> = {
        name: data.name,
        category: data.category || null,
        location: data.location,
        unit: data.unit || '',
        description: data.description || '',
      };
      
      // Include quantity for reusable items
      if ((item.item_type || item.type) === 'reusable' && data.quantity !== undefined) {
        updateData.quantity = data.quantity ?? 1;
      }

      updateItem(
        { id: item.id, data: updateData },
        {
          onSuccess: () => {
            if (itemImage) {
              uploadImage({ itemId: item.id, file: itemImage, is_primary: true }, {
                onSuccess: () => { form.reset(); setItemImage(null); onOpenChange(false); onSuccess?.(); },
              });
            } else {
              form.reset();
              onOpenChange(false);
              onSuccess?.();
            }
          },
        }
      );
    } else {
      // Create new item
      const submitData = {
        name: data.name,
        category: data.category || null,
        location: data.location,
        type: data.type,
        quantity: data.type === 'consumable' 
          ? (data.quantity ?? 0) 
          : (data.quantity ?? 1),
        unit: data.unit || '',
        description: data.description || '',
      };

      createItem(submitData, {
        onSuccess: (createdItem) => {
          const finishCreate = () => {
            form.reset();
            setItemImage(null);
            onOpenChange(false);
            onSuccess?.();
          };
          if (itemImage) {
            uploadImage({ itemId: createdItem.id, file: itemImage, is_primary: true }, { onSuccess: finishCreate, onError: finishCreate });
          } else {
            finishCreate();
          }
        },
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? '编辑物品' : '新增物品'}</DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {/* 名称 */}
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>名称 *</FormLabel>
                  <FormControl>
                    <Input placeholder="例如：MacBook Pro 14寸 / A4打印纸" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* 类型 */}
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>类型 *</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isEditing}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="选择物品类型" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="reusable">可重复使用</SelectItem>
                      <SelectItem value="consumable">消耗品</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* 数量 - 消耗品和可重复使用都显示 */}
            {watchType === 'consumable' && (
              <FormField
                control={form.control}
                name="quantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>数量 *</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        placeholder="例如：100"
                        {...field}
                        value={field.value ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          field.onChange(val === '' ? null : Number(val));
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            
            {/* 数量 - 可重复使用物品 */}
            {watchType === 'reusable' && (
              <FormField
                control={form.control}
                name="quantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>数量</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        placeholder="默认为1"
                        {...field}
                        value={field.value ?? 1}
                        onChange={(e) => {
                          const val = e.target.value;
                          field.onChange(val === '' ? 1 : Number(val));
                        }}
                      />
                    </FormControl>
                    <FormDescription className="text-xs">
                      相同物品的数量，可同时借出多件
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* 分类 */}
            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>分类</FormLabel>
                  <FormControl>
                    <TreeSelect
                      nodes={categories || []}
                      value={field.value ?? undefined}
                      onChange={(val: number | undefined) => field.onChange(val ?? null)}
                      placeholder="选择分类"
                      loading={categoriesLoading}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* 库位 */}
            <FormField
              control={form.control}
              name="location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>库位 *</FormLabel>
                  <FormControl>
                    <TreeSelect
                      nodes={locations || []}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="选择库位"
                      loading={locationsLoading}
                      showCode
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* 物品图片：可上传相册图片或直接调用手机摄像头 */}
            <div className="space-y-3 rounded-lg border p-3">
              <div>
                <FormLabel>物品图片（可选）</FormLabel>
                <FormDescription className="text-xs">可从设备选择图片，或使用手机后置摄像头现场拍摄。保存物品后自动关联图片。</FormDescription>
              </div>
              <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => setItemImage(e.target.files?.[0] ?? null)} />
              <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => setItemImage(e.target.files?.[0] ?? null)} />
              {itemImage && <div className="text-sm text-muted-foreground truncate">{itemImage.name}</div>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => imageInputRef.current?.click()}><ImagePlus className="mr-2 h-4 w-4" />上传图片</Button>
                <Button type="button" variant="outline" onClick={() => cameraInputRef.current?.click()}><Camera className="mr-2 h-4 w-4" />手机拍照</Button>
                {itemImage && <Button type="button" variant="ghost" onClick={() => { setItemImage(null); if(imageInputRef.current) imageInputRef.current.value=''; if(cameraInputRef.current) cameraInputRef.current.value=''; }}><X className="mr-2 h-4 w-4" />移除</Button>}
              </div>
            </div>

            {/* 单位 */}
            <FormField
              control={form.control}
              name="unit"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>单位</FormLabel>
                  <FormControl>
                    <Input placeholder="如：个、件、箱" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* 描述 */}
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>描述</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="例如：2023年采购，保修期至2026年 / 规格：500张/包"
                      className="resize-none"
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormDescription>
              物品登记完成后，可在「发票登记」中关联一张或多张发票，并为每张发票上传对应证明附件。
            </FormDescription>

            <DialogFooter className="flex-col sm:flex-row gap-2">
              {isEditing && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={isPending}
                      className="sm:mr-auto"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      删除
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>确认删除物品？</AlertDialogTitle>
                      <AlertDialogDescription>
                        删除后物品数据将被永久移除，此操作不可恢复。
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>取消</AlertDialogCancel>
                      <AlertDialogAction onClick={handleDelete}>
                        确认删除
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? '提交中...' : isEditing ? '保存' : '创建'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
