import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import {
  createRatingAttribute,
  deleteRatingAttribute,
  listRatingAttributes,
  updateRatingAttribute,
  type RatingAttribute,
} from '../api/ratings'
import type { ApiError } from '../api/client'
import { useMyMembership } from '../hooks/useMyMembership'
import PageHeaderTitle from '../components/PageHeaderTitle'
import PageHeaderAction from '../components/PageHeaderAction'
import Drawer from '../components/Drawer'
import { EditIcon, PlusIcon } from '../components/NavIcons'

export default function ManageRatingAttributes() {
  const { id } = useParams<{ id: string }>()
  const teamId = id as string
  const queryClient = useQueryClient()
  const { isCoachOrAdmin } = useMyMembership(teamId)

  const [addOpen, setAddOpen] = useState(false)
  const [newAttrName, setNewAttrName] = useState('')
  const [newAttrScale, setNewAttrScale] = useState('10')

  const [editingAttr, setEditingAttr] = useState<RatingAttribute | null>(null)
  const [editName, setEditName] = useState('')
  const [editScale, setEditScale] = useState('')
  const [editActive, setEditActive] = useState(true)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const attributesQuery = useQuery({
    queryKey: ['rating-attributes', teamId],
    queryFn: () => listRatingAttributes(teamId),
  })

  function invalidate() {
    return queryClient.invalidateQueries({ queryKey: ['rating-attributes', teamId] })
  }

  const createAttrMutation = useMutation({
    mutationFn: () =>
      createRatingAttribute(teamId, { name: newAttrName, scale_max: Number(newAttrScale) }),
    onSuccess: () => {
      invalidate()
      setNewAttrName('')
      setNewAttrScale('10')
      setAddOpen(false)
    },
  })

  const updateAttrMutation = useMutation({
    mutationFn: () =>
      updateRatingAttribute(editingAttr!.id, {
        name: editName,
        scale_max: Number(editScale),
        is_active: editActive,
      }),
    onSuccess: () => {
      invalidate()
      closeEdit()
    },
  })

  const deleteAttrMutation = useMutation<void, ApiError>({
    mutationFn: () => deleteRatingAttribute(editingAttr!.id),
    onSuccess: () => {
      invalidate()
      closeEdit()
    },
  })

  function openEdit(attr: RatingAttribute) {
    setEditingAttr(attr)
    setEditName(attr.name)
    setEditScale(attr.scale_max.toString())
    setEditActive(attr.is_active)
    setConfirmingDelete(false)
  }

  function closeEdit() {
    setEditingAttr(null)
    setConfirmingDelete(false)
  }

  if (!isCoachOrAdmin) {
    return (
      <div className="card">
        <p style={{ margin: 0 }}>Coaches and admins manage rating attributes.</p>
      </div>
    )
  }

  return (
    <div>
      <PageHeaderTitle text="Rating attributes" />
      <PageHeaderAction>
        <button className="icon-btn" type="button" onClick={() => setAddOpen(true)} aria-label="Add attribute">
          <PlusIcon />
        </button>
      </PageHeaderAction>

      <div className="divided-list">
        {(attributesQuery.data ?? []).map((attr) => (
          <div key={attr.id} className="divided-list-item">
            <div className="grow t1">
              {attr.name} <span className="t2">/ {attr.scale_max}</span>
              {!attr.is_active && (
                <span className="badge" style={{ marginLeft: 6 }}>
                  retired
                </span>
              )}
            </div>
            <button
              className="icon-btn"
              type="button"
              onClick={() => openEdit(attr)}
              aria-label={`Edit ${attr.name}`}
            >
              <EditIcon />
            </button>
          </div>
        ))}
        {attributesQuery.data?.length === 0 && (
          <p className="divided-list-item" style={{ margin: 0 }}>
            No attributes yet.
          </p>
        )}
      </div>

      <Drawer open={addOpen} onClose={() => setAddOpen(false)} title="Add attribute">
        <div className="field">
          <label className="label" htmlFor="new-attr-name">
            Name
          </label>
          <input
            id="new-attr-name"
            type="text"
            value={newAttrName}
            onChange={(e) => setNewAttrName(e.target.value)}
            placeholder="e.g. Finishing"
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="new-attr-scale">
            Scale (out of)
          </label>
          <input
            id="new-attr-scale"
            type="number"
            min={1}
            value={newAttrScale}
            onChange={(e) => setNewAttrScale(e.target.value)}
          />
        </div>
        {createAttrMutation.isError && <p className="error-text">Couldn't add that attribute.</p>}
        <button
          className="btn btn-primary"
          type="button"
          onClick={() => createAttrMutation.mutate()}
          disabled={createAttrMutation.isPending || !newAttrName.trim()}
        >
          {createAttrMutation.isPending ? 'Adding…' : 'Add attribute'}
        </button>
      </Drawer>

      <Drawer open={!!editingAttr} onClose={closeEdit} title="Edit attribute">
        <div className="field">
          <label className="label" htmlFor="edit-attr-name">
            Name
          </label>
          <input
            id="edit-attr-name"
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="edit-attr-scale">
            Scale (out of)
          </label>
          <input
            id="edit-attr-scale"
            type="number"
            min={1}
            value={editScale}
            onChange={(e) => setEditScale(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="checkbox"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
            />
            Active (uncheck to retire without deleting)
          </label>
        </div>
        {updateAttrMutation.isError && <p className="error-text">Couldn't save changes.</p>}
        <button
          className="btn btn-primary"
          type="button"
          style={{ marginBottom: 20 }}
          onClick={() => updateAttrMutation.mutate()}
          disabled={updateAttrMutation.isPending || !editName.trim()}
        >
          {updateAttrMutation.isPending ? 'Saving…' : 'Save'}
        </button>

        <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
          {!confirmingDelete ? (
            <button className="btn btn-danger" type="button" onClick={() => setConfirmingDelete(true)}>
              Delete attribute
            </button>
          ) : (
            <>
              <p style={{ margin: '0 0 12px' }}>
                Delete "{editingAttr?.name}"? This can't be undone.
              </p>
              {deleteAttrMutation.isError && (
                <p className="error-text">{deleteAttrMutation.error.message}</p>
              )}
              <div className="inline-form">
                <button
                  className="btn btn-danger"
                  type="button"
                  onClick={() => deleteAttrMutation.mutate()}
                  disabled={deleteAttrMutation.isPending}
                >
                  {deleteAttrMutation.isPending ? 'Deleting…' : 'Yes, delete'}
                </button>
                <button className="btn btn-ghost" type="button" onClick={() => setConfirmingDelete(false)}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      </Drawer>
    </div>
  )
}
