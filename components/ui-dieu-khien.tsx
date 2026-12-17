"use client";

import {
  Children,
  Fragment,
  isValidElement,
  useId,
  type ChangeEvent,
  type ComponentPropsWithRef,
  type ReactNode,
} from "react";
import { cn } from "cn";

import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Label } from "@/components/ui/label";
import { BieuTuong, lopONhap } from "./ui-co-ban";

type LuaChon = { value: string; nhan: ReactNode; disabled?: boolean };

/** Đọc các thẻ <option> để chuyển sang Select của shadcn mà không phải sửa nơi gọi. */
function docLuaChon(children: ReactNode): LuaChon[] {
  const ds: LuaChon[] = [];
  Children.forEach(children, (con) => {
    if (!isValidElement(con)) return;
    if (con.type === Fragment) {
      ds.push(...docLuaChon((con.props as { children?: ReactNode }).children));
      return;
    }
    if (con.type === "option") {
      const p = con.props as {
        value?: string | number | readonly string[];
        children?: ReactNode;
        disabled?: boolean;
      };
      const value = p.value == null ? "" : String(p.value);
      ds.push({ value, nhan: p.children ?? value, disabled: p.disabled });
    }
  });
  return ds;
}

export function OChon({
  className = "",
  children,
  onChange,
  value,
  defaultValue,
  disabled,
  name,
  id,
  required,
  multiple,
  "aria-label": ariaLabel,
  title,
}: ComponentPropsWithRef<"select">) {
  // Trình duyệt vẫn cần select gốc cho trường hợp chọn nhiều; các màn hiện tại
  // chỉ dùng chọn một nên nhánh này chủ yếu để giữ tương thích API.
  if (multiple) {
    return (
      <select
        className={lopONhap(className)}
        onChange={onChange}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        name={name}
        id={id}
        required={required}
        aria-label={ariaLabel}
        title={title}
        multiple
      >
        {children}
      </select>
    );
  }

  const ds = docLuaChon(children);
  const giaTri = value == null ? undefined : String(value);
  const macDinh = defaultValue == null ? undefined : String(defaultValue);

  return (
    <Select
      items={ds.map((o) => ({ value: o.value, label: o.nhan }))}
      value={giaTri}
      defaultValue={macDinh}
      disabled={disabled}
      name={name}
      required={required}
      onValueChange={(v) => {
        if (!onChange) return;
        const giaTriMoi = v == null ? "" : String(v);
        onChange({
          target: { value: giaTriMoi },
          currentTarget: { value: giaTriMoi },
        } as unknown as ChangeEvent<HTMLSelectElement>);
      }}
    >
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        title={title}
        className={cn("h-9", lopONhap(className), "data-placeholder:text-muc-mo")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        <SelectGroup>
          {ds.map((o, i) => (
            <SelectItem key={`${o.value}-${i}`} value={o.value} disabled={o.disabled}>
              {o.nhan}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}


/**
 * Ô tìm kiếm: biểu tượng kính lúp nằm sẵn trong khung, nút xoá hiện khi có chữ.
 * Dùng chung để ô tìm ở mọi màn hình cùng một dáng.
 */
export function OTim({
  className = "",
  ...rest
}: ComponentPropsWithRef<"input"> & { className?: string }) {
  const co = Boolean(rest.value);
  return (
    <div className={`relative ${/(^|\s)w-/.test(className) ? "" : "flex-1"} ${className}`}>
      <InputGroup className="h-9 rounded-md border-ke-dam bg-white shadow-[inset_0_1px_2px_rgb(19_30_25/0.04)] focus-within:border-muc focus-within:ring-2 focus-within:ring-muc/20">
        <InputGroupAddon className="pl-3 text-muc-mo">
          <BieuTuong ten="tim" className="h-4 w-4" />
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          {...rest}
          className="h-9 pr-8 text-sm text-muc placeholder:text-muc-mo [&::-webkit-search-cancel-button]:appearance-none"
        />
        {co && (
          <InputGroupAddon align="inline-end" className="pr-1.5">
            <InputGroupButton
              size="icon-xs"
              onClick={(e) => {
                // Xoá chữ rồi trả focus về ô nhập, gọi đúng onChange của nơi dùng
                const o = e.currentTarget.parentElement?.parentElement?.querySelector("input");
                if (!o) return;
                const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
                setter?.call(o, "");
                o.dispatchEvent(new Event("input", { bubbles: true }));
                o.focus();
              }}
              className="rounded-sm text-muc-mo hover:bg-muc/6 hover:text-muc"
              aria-label="Xoá từ khoá"
              title="Xoá từ khoá"
            >
              <BieuTuong ten="xoa" className="h-3.5 w-3.5" />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
    </div>
  );
}

/**
 * Nhóm chọn nhanh khoảng ngày (Hôm nay / 7 ngày / Tháng này / Tất cả) đóng
 * khung như một phím gạt: mục đang áp dụng là mực đặc. Thay cho dãy nút rời
 * khiến người dùng phải đoán nút nào đang bật.
 *
 * Trên điện thoại, khung gạt cho phím sang mép trái và các ô vẫn nằm trên một
 * hàng — vẫn nhập được ngày bằng ô ngày kế bên.
 */
export function OChonKhoang<T extends string>({
  giaTri,
  onDoi,
  chon,
  className = "",
}: {
  giaTri: T | "";
  onDoi: (k: T) => void;
  chon: { khoa: T; nhan: string }[];
  className?: string;
}) {
  return (
    <ToggleGroup
      aria-label="Chọn nhanh khoảng ngày"
      value={giaTri ? [giaTri] : []}
      onValueChange={(v) => {
        const k = v[0];
        if (k) onDoi(k as T);
      }}
      spacing={2}
      className={`flex shrink-0 items-center gap-0.5 overflow-x-auto rounded-md border border-ke-dam bg-white p-0.5 shadow-xs ${className}`}
    >
      {chon.map((c) => {
        const bat = c.khoa === giaTri;
        return (
          <ToggleGroupItem
            key={c.khoa}
            value={c.khoa}
            aria-label={c.nhan}
            className={`h-7 min-w-0 shrink-0 rounded-sm px-2 font-mono text-[10.5px] font-medium tracking-[0.04em] whitespace-nowrap uppercase transition-colors sm:px-2.5 ${
              bat
                ? "border-transparent bg-muc! text-giay-cao! hover:bg-muc-dam!"
                : "border-transparent bg-transparent text-muc-nhat hover:bg-giay hover:text-muc"
            }`}
          >
            {c.nhan}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

/** Công tắc dạng ô chọn: dùng cho các bộ lọc bật/tắt (vd. "Chỉ phiếu còn thiếu"). */
export function OCongTac({
  bat,
  onDoi,
  children,
  sac = "muc",
  title,
}: {
  bat: boolean;
  onDoi: (v: boolean) => void;
  children: ReactNode;
  sac?: "muc" | "moc";
  title?: string;
}) {
  const id = useId();
  const mau =
    sac === "moc"
      ? "border-moc/45 bg-moc-nhat text-moc"
      : "border-muc/35 bg-muc/6 text-muc";
  return (
    <Label
      htmlFor={id}
      title={title}
      className={`flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-[13px] font-normal transition select-none ${
        bat ? `${mau} font-medium` : "border-ke-dam bg-white text-muc-nhat shadow-xs hover:border-muc/40 hover:text-muc"
      }`}
    >
      <Checkbox
        id={id}
        checked={bat}
        onCheckedChange={(v) => onDoi(Boolean(v))}
        className={sac === "moc" ? "data-checked:border-moc data-checked:bg-moc" : ""}
      />
      {children}
    </Label>
  );
}

/* ---------------------------- Hộp thoại ---------------------------- */

export function HopThoai({
  mo,
  dong,
  tieuDe,
  children,
  chanTrang,
  rong = "max-w-lg",
  khoaEsc = false,
}: {
  mo: boolean;
  dong: () => void;
  tieuDe: ReactNode;
  children: ReactNode;
  chanTrang?: ReactNode;
  rong?: string;
  /** Giữ Escape cho hộp thoại con đang mở trên hộp thoại này. */
  khoaEsc?: boolean;
}) {
  return (
    <Dialog
      open={mo}
      onOpenChange={(open, details) => {
        if (open) return;
        if (khoaEsc && details.reason === "escape-key") {
          details.cancel();
          return;
        }
        dong();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className={cn(
          // `grid-cols-[minmax(0,1fr)]`: cột co được theo bề rộng hộp thoại, nhờ vậy bảng
          // rộng bên trong tự cuộn trong khung `.mem-cuon` thay vì đẩy cả hộp thoại tràn ngang.
          "top-12 grid-cols-[minmax(0,1fr)] max-h-[calc(100dvh-3rem)] translate-y-0 gap-0 overflow-y-auto rounded-lg border border-ke-dam bg-giay-cao p-0 shadow-noi",
          rong
        )}
      >
        <DialogHeader className="khia flex flex-row items-center justify-between gap-3 px-5 py-3.5">
          <DialogTitle className="font-serif text-[16px] leading-tight font-semibold tracking-[-0.01em] text-muc">
            {tieuDe}
          </DialogTitle>
          <DialogClose
            render={
              <button
                type="button"
                className="rounded-md p-1.5 text-muc-mo transition hover:bg-muc/6 hover:text-muc"
                aria-label="Đóng"
              />
            }
          >
            <BieuTuong ten="dong" className="h-4 w-4" />
          </DialogClose>
        </DialogHeader>
        <DialogDescription className="sr-only">
          {typeof tieuDe === "string" ? tieuDe : "Hộp thoại"}
        </DialogDescription>
        <div className="px-5 py-4">{children}</div>
        {chanTrang && (
          <DialogFooter className="mx-0 mb-0 flex-row items-center justify-end gap-2 rounded-none border-t border-ke bg-giay px-5 py-3">
            {chanTrang}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
